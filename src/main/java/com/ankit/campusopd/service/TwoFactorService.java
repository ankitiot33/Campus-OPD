package com.ankit.campusopd.service;

import com.ankit.campusopd.config.JwtService;
import com.ankit.campusopd.config.UserDirectory;
import com.ankit.campusopd.dto.Dtos.TwoFactorSetup;
import com.ankit.campusopd.dto.Dtos.TwoFactorStatus;
import com.ankit.campusopd.model.Role;
import com.ankit.campusopd.model.User;
import com.ankit.campusopd.repository.UserRepository;
import com.ankit.campusopd.security.SecretBox;
import com.ankit.campusopd.security.Totp;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HexFormat;
import java.util.List;
import java.util.concurrent.ConcurrentHashMap;

@Service
public class TwoFactorService {
    private static final String ISSUER = "Campus OPD";
    private static final SecureRandom RNG = new SecureRandom();

    private final UserRepository users;
    private final JwtService jwt;
    private final LoginThrottle throttle;
    private final AuditService audit;
    private final UserDirectory directory;
    private final ConcurrentHashMap<String, Long> lastStep = new ConcurrentHashMap<>();

    public TwoFactorService(UserRepository users, JwtService jwt, LoginThrottle throttle,
                            AuditService audit, UserDirectory directory) {
        this.users = users;
        this.jwt = jwt;
        this.throttle = throttle;
        this.audit = audit;
        this.directory = directory;
    }

    private SecretBox box() {
        return new SecretBox(jwt.boxKey());
    }

    public boolean required(User u) {
        return u.getRole() == Role.STAFF && Boolean.TRUE.equals(u.getTotpEnabled()) && u.getTotpSecret() != null;
    }

    public TwoFactorStatus status(String email) {
        User u = find(email);
        return new TwoFactorStatus(required(u), !jwt.isEphemeralKey());
    }

    public TwoFactorSetup setup(String email) {
        if (jwt.isEphemeralKey()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "The administrator must set JWT_SECRET on the server first, otherwise this setup would be lost on restart.");
        }
        User u = find(email);
        if (required(u)) throw new ResponseStatusException(HttpStatus.CONFLICT, "2-step verification is already on.");
        String secret = Totp.newSecret();
        u.setTotpSecret(box().encrypt(secret));
        u.setTotpEnabled(false);
        users.save(u);
        return new TwoFactorSetup(secret, Totp.otpauthUri(ISSUER, u.getEmail(), secret));
    }

    public List<String> enable(String email, String code) {
        User u = find(email);
        if (u.getTotpSecret() == null) throw new ResponseStatusException(HttpStatus.CONFLICT, "Start the setup first.");
        if (required(u)) throw new ResponseStatusException(HttpStatus.CONFLICT, "2-step verification is already on.");
        throttle.check("totp|" + email);
        if (!checkTotp(u, code)) {
            throttle.fail("totp|" + email);
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "That code is not right. Check the time on your phone and try again.");
        }
        throttle.success("totp|" + email);
        List<String> codes = new ArrayList<>();
        List<String> hashes = new ArrayList<>();
        for (int i = 0; i < 8; i++) {
            String raw = HexFormat.of().formatHex(randomBytes(4));
            codes.add(raw.substring(0, 4) + "-" + raw.substring(4));
            hashes.add(recoveryHash(raw));
        }
        u.setRecoveryHashes(String.join(",", hashes));
        u.setTotpEnabled(true);
        users.save(u);
        directory.evict(email);
        audit.record(email, "AUTH_2FA_ON", null, "2-step verification turned on");
        return codes;
    }

    public void disable(String email, String code) {
        User u = find(email);
        if (!required(u)) throw new ResponseStatusException(HttpStatus.CONFLICT, "2-step verification is not on.");
        verifyLogin(u, code);
        u.setTotpEnabled(false);
        u.setTotpSecret(null);
        u.setRecoveryHashes(null);
        users.save(u);
        directory.evict(email);
        audit.record(email, "AUTH_2FA_OFF", null, "2-step verification turned off");
    }

    public void verifyLogin(User u, String code) {
        String key = "totp|" + u.getEmail();
        throttle.check(key);
        String c = code == null ? "" : code.trim();
        boolean ok = c.matches("\\d{6}") ? checkTotp(u, c) : useRecoveryCode(u, c);
        if (!ok) {
            throttle.fail(key);
            audit.record(u.getEmail(), "AUTH_2FA_FAIL", null, "Wrong authenticator or recovery code");
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Incorrect authenticator code. Please sign in again.");
        }
        throttle.success(key);
    }


    private boolean checkTotp(User u, String code) {
        String secret;
        try {
            secret = box().decrypt(u.getTotpSecret());
        } catch (IllegalStateException e) {
            return false;
        }
        long step = Totp.verify(secret, code == null ? "" : code.trim(), System.currentTimeMillis() / 1000);
        if (step < 0) return false;
        boolean[] fresh = {false};
        lastStep.compute(u.getEmail(), (k, last) -> {
            if (last == null || step > last) { fresh[0] = true; return step; }
            return last;
        });
        return fresh[0];
    }

    private boolean useRecoveryCode(User u, String entered) {
        String raw = entered.toLowerCase().replace("-", "").replace(" ", "");
        if (!raw.matches("[0-9a-f]{8}") || u.getRecoveryHashes() == null || u.getRecoveryHashes().isEmpty()) return false;
        String h = recoveryHash(raw);
        List<String> left = new ArrayList<>(Arrays.asList(u.getRecoveryHashes().split(",")));
        boolean hit = false;
        for (String x : left) {
            if (MessageDigest.isEqual(x.getBytes(StandardCharsets.UTF_8), h.getBytes(StandardCharsets.UTF_8))) hit = true;
        }
        if (!hit) return false;
        left.removeIf(x -> MessageDigest.isEqual(x.getBytes(StandardCharsets.UTF_8), h.getBytes(StandardCharsets.UTF_8)));
        u.setRecoveryHashes(String.join(",", left));
        users.save(u);
        audit.record(u.getEmail(), "AUTH_RECOVERY_USED", null, "A recovery code was used (" + left.size() + " left)");
        return true;
    }

    private String recoveryHash(String raw) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(jwt.boxKey(), "HmacSHA256"));
            return HexFormat.of().formatHex(mac.doFinal(("recovery|" + raw).getBytes(StandardCharsets.UTF_8)));
        } catch (Exception e) {
            throw new IllegalStateException("HMAC unavailable", e);
        }
    }

    private static byte[] randomBytes(int n) {
        byte[] b = new byte[n];
        RNG.nextBytes(b);
        return b;
    }

    private User find(String email) {
        User u = users.findByEmail(email)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Please sign in again."));
        if (u.getRole() != Role.STAFF) throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only for staff accounts.");
        return u;
    }
}
