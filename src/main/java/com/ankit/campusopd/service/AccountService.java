package com.ankit.campusopd.service;

import com.ankit.campusopd.config.UserDirectory;
import com.ankit.campusopd.dto.Dtos.DeleteAccountRequest;
import com.ankit.campusopd.dto.Dtos.PrescriptionResponse;
import com.ankit.campusopd.model.EmergencyAlert;
import com.ankit.campusopd.model.QueueToken;
import com.ankit.campusopd.model.Role;
import com.ankit.campusopd.model.TokenStatus;
import com.ankit.campusopd.model.User;
import com.ankit.campusopd.repository.EmergencyRepository;
import com.ankit.campusopd.repository.PrescriptionRepository;
import com.ankit.campusopd.repository.TokenRepository;
import com.ankit.campusopd.repository.UserRepository;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
public class AccountService {
    private static final List<TokenStatus> ACTIVE = List.of(TokenStatus.WAITING, TokenStatus.IN_PROGRESS);

    private final UserRepository users;
    private final TokenRepository tokens;
    private final PrescriptionRepository prescriptions;
    private final EmergencyRepository emergencies;
    private final PasswordEncoder encoder;
    private final LoginThrottle throttle;
    private final OtpService otp;
    private final AuditService audit;
    private final UserDirectory directory;

    public AccountService(UserRepository users, TokenRepository tokens, PrescriptionRepository prescriptions,
                          EmergencyRepository emergencies, PasswordEncoder encoder, LoginThrottle throttle,
                          OtpService otp, AuditService audit, UserDirectory directory) {
        this.users = users;
        this.tokens = tokens;
        this.prescriptions = prescriptions;
        this.emergencies = emergencies;
        this.encoder = encoder;
        this.throttle = throttle;
        this.otp = otp;
        this.audit = audit;
        this.directory = directory;
    }

    public Map<String, Object> export(String email) {
        User u = find(email);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("exportedAt", Instant.now().toString());

        Map<String, Object> profile = new LinkedHashMap<>();
        profile.put("name", u.getName());
        profile.put("email", u.getEmail());
        profile.put("role", u.getRole().name().toLowerCase());
        profile.put("emailVerified", u.isEmailVerified());
        profile.put("createdAt", String.valueOf(u.getCreatedAt()));
        out.put("profile", profile);

        List<Map<String, Object>> visits = new ArrayList<>();
        List<Map<String, Object>> rx = new ArrayList<>();
        List<Map<String, Object>> alerts = new ArrayList<>();
        if (u.getRole() == Role.PATIENT) {
            for (QueueToken t : tokens.findByPatientIdOrderByIdDesc(u.getId())) {
                Map<String, Object> m = new LinkedHashMap<>();
                m.put("token", t.getTokenNumber());
                m.put("department", t.getDepartment());
                m.put("status", t.getStatus().name().toLowerCase());
                m.put("issuedAt", String.valueOf(t.getIssuedAt()));
                m.put("calledAt", t.getCalledAt() == null ? null : t.getCalledAt().toString());
                m.put("completedAt", t.getCompletedAt() == null ? null : t.getCompletedAt().toString());
                visits.add(m);
            }
            for (PrescriptionResponse p : prescriptions.findByPatientIdOrderByDateDesc(u.getId())
                    .stream().map(PrescriptionResponse::of).toList()) {
                Map<String, Object> m = new LinkedHashMap<>();
                m.put("date", String.valueOf(p.date()));
                m.put("doctor", p.doctorName());
                m.put("department", p.department());
                m.put("diagnosis", p.diagnosis());
                m.put("medicines", p.medicines());
                m.put("dosageInstructions", p.dosageInstructions());
                m.put("remarks", p.remarks());
                rx.add(m);
            }
            for (EmergencyAlert a : emergencies.findByReporterId(u.getId())) {
                Map<String, Object> m = new LinkedHashMap<>();
                m.put("code", a.getCode());
                m.put("category", a.getCategory());
                m.put("location", a.getLocation());
                m.put("status", a.getStatus().name().toLowerCase());
                m.put("raisedAt", String.valueOf(a.getRaisedAt()));
                alerts.add(m);
            }
        }
        out.put("visits", visits);
        out.put("prescriptions", rx);
        out.put("emergencyAlerts", alerts);
        audit.record(u.getRole() == Role.STAFF ? u.getEmail() : "user#" + u.getId(), "ACCOUNT_EXPORT", null, "Downloaded own data");
        return out;
    }

    @Transactional
    public void deleteAccount(String email, DeleteAccountRequest req) {
        User u = find(email);
        if (u.getRole() != Role.PATIENT) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Staff accounts are removed by the administrator.");
        }
        throttle.check(email);
        boolean ok;
        if (u.getPasswordHash() != null) {
            String pw = req == null || req.password() == null ? "" : req.password();
            ok = !pw.isEmpty() && pw.getBytes(StandardCharsets.UTF_8).length <= 72 && encoder.matches(pw, u.getPasswordHash());
        } else {
            String typed = req == null || req.confirmEmail() == null ? "" : req.confirmEmail().trim().toLowerCase();
            ok = typed.equals(u.getEmail());
        }
        if (!ok) {
            throttle.fail(email);
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "That doesn't match. Your account was not deleted.");
        }
        if (tokens.findFirstByPatientIdAndStatusIn(u.getId(), ACTIVE).isPresent()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "You have an active token. Cancel it or finish the visit first, then delete your account.");
        }
        throttle.success(email);

        Long id = u.getId();
        emergencies.scrubReporter(id);
        otp.forget(email);
        u.setName("Deleted user");
        u.setEmail("deleted-" + id + "@deleted.invalid");
        u.setPasswordHash(null);
        u.setEmailVerified(false);
        u.setTokensValidAfter(Instant.now().truncatedTo(ChronoUnit.SECONDS).plusSeconds(1));
        users.save(u);
        directory.evict(email);
        audit.record("user#" + id, "ACCOUNT_DELETED", null, "Student deleted their account");
    }

    private User find(String email) {
        return users.findByEmail(email)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Please sign in again."));
    }
}
