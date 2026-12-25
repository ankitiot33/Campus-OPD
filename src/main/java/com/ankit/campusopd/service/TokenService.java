package com.ankit.campusopd.service;

import com.ankit.campusopd.dto.Dtos.*;
import com.ankit.campusopd.model.*;
import com.ankit.campusopd.repository.PrescriptionRepository;
import com.ankit.campusopd.repository.TokenRepository;
import com.ankit.campusopd.repository.UserRepository;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

@Service
public class TokenService {
    public static final Map<String, String> DEPT_CODES = Map.of(
            "General Medicine", "GM", "Dental", "DN", "ENT", "ENT",
            "Orthopedics", "OR", "Gynaecology", "GY", "Dermatology", "DM");
    public static final List<String> DEPT_ORDER = List.of(
            "General Medicine", "Dental", "ENT", "Orthopedics", "Gynaecology", "Dermatology");
    private static final List<TokenStatus> ACTIVE = List.of(TokenStatus.WAITING, TokenStatus.IN_PROGRESS);

    private record Counts(long waiting, long served, List<DeptCountResponse> byDept, List<DeptServing> serving, long at) {}

    private final TokenRepository tokens;
    private final UserRepository users;
    private final PrescriptionRepository prescriptions;
    private final OpdHours hours;

    private final Object generateLock = new Object();
    private volatile LocalDate lastExpired;
    private volatile Counts countsCache;
    private final ConcurrentHashMap<String, double[]> avgCache = new ConcurrentHashMap<>();

    public TokenService(TokenRepository tokens, UserRepository users,
                        PrescriptionRepository prescriptions, OpdHours hours) {
        this.tokens = tokens;
        this.users = users;
        this.prescriptions = prescriptions;
        this.hours = hours;
    }


    public TokenResponse generate(String email, String department) {
        String code = DEPT_CODES.get(department);
        if (code == null) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Please choose a department.");
        if (hours.isEnforced() && !hours.isOpenNow()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "The OPD is closed right now. Timings: " + hours.describe() + ".");
        }
        User patient = currentUser(email);
        LocalDate today = LocalDate.now(OpdHours.IST);

        synchronized (generateLock) {
            ensureExpired();
            if (tokens.findFirstByPatientIdAndStatusIn(patient.getId(), ACTIVE).isPresent()) {
                throw alreadyActive();
            }
            for (int attempt = 0; attempt < 8; attempt++) {
                int next = tokens.findMaxSequence(department, today) + 1;
                QueueToken t = new QueueToken();
                t.setPatient(patient);
                t.setDepartment(department);
                t.setTokenDate(today);
                t.setSequenceNo(next);
                t.setTokenNumber(String.format("%s-%03d", code, next));
                t.setActiveKey(patient.getId());
                try {
                    QueueToken saved = tokens.saveAndFlush(t);
                    countsCache = null;
                    return toResponse(saved, position(saved), true);
                } catch (DataIntegrityViolationException e) {
                    if (tokens.findFirstByPatientIdAndStatusIn(patient.getId(), ACTIVE).isPresent()) {
                        throw alreadyActive();
                    }
                    pause(attempt);
                }
            }
        }
        throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "The server is busy. Please try again.");
    }

    public TokenResponse myActive(String email) {
        ensureExpired();
        User patient = currentUser(email);
        return tokens.findFirstByPatientIdAndStatusIn(patient.getId(), ACTIVE)
                .map(t -> toResponse(t, t.getStatus() == TokenStatus.WAITING ? position(t) : 0, true))
                .orElse(null);
    }

    public DeptCountResponse deptCount(String department) {
        if (!DEPT_CODES.containsKey(department)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Unknown department.");
        }
        return new DeptCountResponse(department, tokens.countByDepartmentAndStatus(department, TokenStatus.WAITING));
    }

    @Transactional
    public TokenResponse cancel(String email, Long id) {
        User patient = currentUser(email);
        QueueToken t = find(id);
        if (!t.getPatient().getId().equals(patient.getId())) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Token not found.");
        }
        if (t.getStatus() != TokenStatus.WAITING) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "This token can't be cancelled any more because the doctor has already called it.");
        }
        close(t, TokenStatus.CANCELLED);
        countsCache = null;
        return toResponse(tokens.save(t), null, false);
    }


    public QueueResponse queue(String department) {
        ensureExpired();
        Instant startOfToday = LocalDate.now(OpdHours.IST).atStartOfDay(OpdHours.IST).toInstant();
        boolean all = department == null || department.isBlank();
        if (!all && !DEPT_CODES.containsKey(department)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Unknown department.");
        }
        List<QueueToken> waiting = all
                ? tokens.findByStatusOrderByIdAsc(TokenStatus.WAITING)
                : tokens.findByStatusAndDepartmentOrderByIdAsc(TokenStatus.WAITING, department);
        List<QueueToken> inProgress = all
                ? tokens.findByStatusOrderByIdAsc(TokenStatus.IN_PROGRESS)
                : tokens.findByStatusAndDepartmentOrderByIdAsc(TokenStatus.IN_PROGRESS, department);
        List<QueueToken> done = all
                ? tokens.findTop50ByStatusOrderByCompletedAtDesc(TokenStatus.COMPLETED)
                : tokens.findTop50ByStatusAndDepartmentOrderByCompletedAtDesc(TokenStatus.COMPLETED, department);
        long doneToday = all
                ? tokens.countByStatusAndCompletedAtAfter(TokenStatus.COMPLETED, startOfToday)
                : tokens.countByStatusAndDepartmentAndCompletedAtAfter(TokenStatus.COMPLETED, department, startOfToday);

        return new QueueResponse(
                waiting.stream().map(t -> toResponse(t, null, false)).toList(),
                inProgress.stream().map(t -> toResponse(t, null, false)).toList(),
                done.stream().map(t -> toResponse(t, null, false)).toList(),
                doneToday);
    }

    @Transactional
    public TokenResponse call(Long id) {
        QueueToken t = find(id);
        if (t.getStatus() != TokenStatus.WAITING) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "This token is no longer waiting. The list has been refreshed.");
        }
        t.setStatus(TokenStatus.IN_PROGRESS);
        t.setCalledAt(Instant.now());
        countsCache = null;
        return toResponse(tokens.save(t), null, false);
    }

    @Transactional
    public TokenResponse skip(Long id) {
        QueueToken t = find(id);
        if (!ACTIVE.contains(t.getStatus())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "This token is already closed.");
        }
        close(t, TokenStatus.SKIPPED);
        countsCache = null;
        return toResponse(tokens.save(t), null, false);
    }

    @Transactional
    public TokenResponse complete(Long id, CompleteRequest req, String staffEmail) {
        String diagnosis = trim(req.diagnosis());
        String medicines = trim(req.medicines());
        String dosage = trim(req.dosageInstructions());
        String remarks = trim(req.remarks());
        if (diagnosis.isEmpty() || medicines.isEmpty() || dosage.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Diagnosis, medicines and dosage instructions are required.");
        }
        if (diagnosis.length() > 500 || medicines.length() > 1000 || dosage.length() > 500 || remarks.length() > 500) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "One of the fields is too long.");
        }
        String doctor = currentUser(staffEmail).getName();
        if (doctor.length() > 120) doctor = doctor.substring(0, 120);

        QueueToken t = find(id);
        if (t.getStatus() != TokenStatus.IN_PROGRESS) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "This patient is not in consultation.");
        }
        Prescription p = new Prescription();
        p.setToken(t);
        p.setPatient(t.getPatient());
        p.setDoctorName(doctor);
        p.setDepartment(t.getDepartment());
        p.setDiagnosis(diagnosis);
        p.setMedicines(medicines);
        p.setDosageInstructions(dosage);
        p.setRemarks(remarks);
        prescriptions.save(p);

        close(t, TokenStatus.COMPLETED);
        countsCache = null;
        return toResponse(tokens.save(t), null, false);
    }


    public PublicStats publicStats() {
        Counts c = counts();
        return new PublicStats(c.waiting(), c.served(), DEPT_CODES.size(), hours.isOpenNow(), hours.describe(),
                c.byDept(), Instant.now(), hours.opensAt(), hours.closesAt(), hours.openDayCodes(), hours.isEnforced(),
                c.serving());
    }

    private Counts counts() {
        Counts c = countsCache;
        long now = System.currentTimeMillis();
        if (c != null && now - c.at() < 5_000) return c;

        Instant startOfToday = LocalDate.now(OpdHours.IST).atStartOfDay(OpdHours.IST).toInstant();
        Map<String, Long> per = new HashMap<>();
        for (Object[] row : tokens.countByDepartmentForStatus(TokenStatus.WAITING)) {
            per.put((String) row[0], ((Number) row[1]).longValue());
        }
        List<DeptCountResponse> by = new ArrayList<>();
        long total = 0;
        for (String d : DEPT_ORDER) {
            long n = per.getOrDefault(d, 0L);
            total += n;
            by.add(new DeptCountResponse(d, n));
        }
        List<DeptServing> serving = new ArrayList<>();
        for (String d : DEPT_ORDER) {
            List<String> next = tokens.findTop3ByStatusAndDepartmentOrderByIdAsc(TokenStatus.WAITING, d)
                    .stream().map(QueueToken::getTokenNumber).toList();
            serving.add(new DeptServing(d, DEPT_CODES.get(d), nowServing(d), next, per.getOrDefault(d, 0L)));
        }
        Counts fresh = new Counts(total,
                tokens.countByStatusAndCompletedAtAfter(TokenStatus.COMPLETED, startOfToday), by, serving, now);
        countsCache = fresh;
        return fresh;
    }


    private void ensureExpired() {
        LocalDate today = LocalDate.now(OpdHours.IST);
        if (!today.equals(lastExpired)) {
            tokens.expireOlderThan(ACTIVE, TokenStatus.EXPIRED, today);
            lastExpired = today;
        }
    }

    public void expireStaleNow() {
        tokens.expireOlderThan(ACTIVE, TokenStatus.EXPIRED, LocalDate.now(OpdHours.IST));
        lastExpired = LocalDate.now(OpdHours.IST);
    }


    private static void close(QueueToken t, TokenStatus status) {
        t.setStatus(status);
        t.setCompletedAt(Instant.now());
        t.setActiveKey(null);
    }

    private static ResponseStatusException alreadyActive() {
        return new ResponseStatusException(HttpStatus.CONFLICT,
                "You already have an active token. Finish or cancel that visit first.");
    }

    private static void pause(int attempt) {
        try {
            Thread.sleep(10L * (attempt + 1));
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }

    private User currentUser(String email) {
        return users.findByEmail(email)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Please sign in again."));
    }

    private QueueToken find(Long id) {
        return tokens.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Token not found."));
    }

    private int position(QueueToken t) {
        return (int) tokens.countByDepartmentAndStatusAndIdLessThan(
                t.getDepartment(), TokenStatus.WAITING, t.getId());
    }

    private double avgMinutes(String dept) {
        long now = System.currentTimeMillis();
        double[] c = avgCache.get(dept);
        if (c != null && now - (long) c[1] < 60_000) return c[0];

        double sum = 0;
        int n = 0;
        for (QueueToken q : tokens.findTop20ByDepartmentAndStatusOrderByCompletedAtDesc(dept, TokenStatus.COMPLETED)) {
            if (q.getCalledAt() != null && q.getCompletedAt() != null) {
                double m = Duration.between(q.getCalledAt(), q.getCompletedAt()).toSeconds() / 60.0;
                if (m >= 0.5 && m <= 60) {
                    sum += m;
                    n++;
                }
            }
        }
        double avg = n >= 3 ? Math.min(30, Math.max(2, sum / n)) : hours.avgMinutes();
        avgCache.put(dept, new double[]{avg, now});
        return avg;
    }

    private String nowServing(String dept) {
        return tokens.findFirstByDepartmentAndTokenDateAndCalledAtNotNullOrderByCalledAtDesc(
                        dept, LocalDate.now(OpdHours.IST))
                .map(QueueToken::getTokenNumber).orElse(null);
    }

    private static String trim(String s) {
        return s == null ? "" : s.trim();
    }

    private static String statusText(TokenStatus s) {
        return switch (s) {
            case WAITING -> "waiting";
            case IN_PROGRESS -> "in-progress";
            case COMPLETED -> "completed";
            case CANCELLED -> "cancelled";
            case SKIPPED -> "skipped";
            case EXPIRED -> "expired";
        };
    }

    private TokenResponse toResponse(QueueToken t, Integer position, boolean withExtras) {
        Integer wait = position == null ? null : (int) Math.ceil(position * avgMinutes(t.getDepartment()));
        String serving = withExtras ? nowServing(t.getDepartment()) : null;
        return new TokenResponse(t.getId(), t.getTokenNumber(), t.getPatient().getName(), t.getDepartment(),
                statusText(t.getStatus()), t.getIssuedAt(), t.getCalledAt(), t.getCompletedAt(),
                position, wait, serving);
    }
}
