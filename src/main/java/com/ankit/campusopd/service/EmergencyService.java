package com.ankit.campusopd.service;

import com.ankit.campusopd.dto.Dtos.*;
import com.ankit.campusopd.model.EmergencyAlert;
import com.ankit.campusopd.model.EmergencyStatus;
import com.ankit.campusopd.model.User;
import com.ankit.campusopd.repository.EmergencyRepository;
import com.ankit.campusopd.repository.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Pattern;

@Service
public class EmergencyService {
    private static final Logger log = LoggerFactory.getLogger(EmergencyService.class);
    private static final SecureRandom RNG = new SecureRandom();

    private static final Set<String> CATEGORIES = Set.of(
            "breathing", "unconscious", "bleeding", "chest-pain", "seizure", "injury", "poisoning", "other");
    private static final List<EmergencyStatus> OPEN = List.of(
            EmergencyStatus.RAISED, EmergencyStatus.ACKNOWLEDGED, EmergencyStatus.ON_THE_WAY, EmergencyStatus.ARRIVED);
    private static final List<EmergencyStatus> CLOSED = List.of(EmergencyStatus.RESOLVED, EmergencyStatus.FALSE_ALARM);
    private static final Pattern PHONE = Pattern.compile("^[+0-9 ()\\-]{8,18}$");
    private static final long WINDOW_MS = 10 * 60 * 1000L;

    private final EmergencyRepository alerts;
    private final UserRepository users;
    private final Object codeLock = new Object();
    private final ConcurrentHashMap<String, Deque<Long>> hits = new ConcurrentHashMap<>();

    public EmergencyService(EmergencyRepository alerts, UserRepository users) {
        this.alerts = alerts;
        this.users = users;
    }


    public EmergencyCreated raise(EmergencyRequest req, String email, String ip) {
        User reporter = email == null ? null : users.findByEmail(email).orElse(null);

        if (reporter != null) {
            EmergencyAlert existing = alerts.findFirstByReporterIdAndStatusIn(reporter.getId(), OPEN).orElse(null);
            if (existing != null) {
                return new EmergencyCreated(view(existing, true), existing.getTrackKey());
            }
        }
        rateLimit(ip, reporter != null);

        String category = clean(req.category()).toLowerCase(Locale.ROOT);
        if (!CATEGORIES.contains(category)) throw bad("Please choose what is happening.");

        String location = clean(req.location());
        if (location.length() < 3 || location.length() > 120) throw bad("Tell us where you are (3 to 120 characters).");

        String description = clean(req.description());
        if (description.length() > 300) throw bad("Please keep the description under 300 characters.");

        boolean someoneElse = Boolean.TRUE.equals(req.forSomeoneElse());
        String name = clean(req.patientName());
        if (name.isEmpty() && reporter != null && !someoneElse) name = reporter.getName();
        if (name.length() < 2 || name.length() > 80) {
            throw bad("Enter the patient's name. If you don't know it, write Unknown.");
        }

        String phone = clean(req.phone());
        if (phone.isEmpty() && reporter == null) throw bad("Enter a phone number so the clinic can reach you.");
        if (!phone.isEmpty() && !PHONE.matcher(phone).matches()) throw bad("That phone number doesn't look right.");

        EmergencyAlert a = new EmergencyAlert();
        a.setReporter(reporter);
        a.setPatientName(name);
        a.setPhone(phone.isEmpty() ? null : phone);
        a.setLocation(location);
        a.setCategory(category);
        a.setDescription(description.isEmpty() ? null : description);
        a.setForSomeoneElse(someoneElse);
        a.setTrackKey(HexFormat.of().formatHex(randomBytes(16)));

        EmergencyAlert saved;
        synchronized (codeLock) {
            Instant startOfToday = LocalDate.now(OpdHours.IST).atStartOfDay(OpdHours.IST).toInstant();
            a.setCode(String.format("EM-%03d", alerts.countByRaisedAtAfter(startOfToday) + 1));
            saved = alerts.save(a);
        }
        log.warn("EMERGENCY {} raised: {} at {} ({})", saved.getCode(), category, location,
                reporter != null ? "account" : "anonymous");
        return new EmergencyCreated(view(saved, true), saved.getTrackKey());
    }

    public EmergencyCreated myActive(String email) {
        User u = users.findByEmail(email).orElse(null);
        if (u == null) return null;
        return alerts.findFirstByReporterIdAndStatusIn(u.getId(), OPEN)
                .map(a -> new EmergencyCreated(view(a, true), a.getTrackKey()))
                .orElse(null);
    }

    public EmergencyView track(Long id, String key) {
        return view(findWithKey(id, key), false);
    }

    @Transactional
    public EmergencyView cancel(Long id, String key) {
        EmergencyAlert a = findWithKey(id, key);
        if (a.getStatus() != EmergencyStatus.RAISED && a.getStatus() != EmergencyStatus.ACKNOWLEDGED) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "The clinic is already on the way. Please tell them directly if you no longer need help.");
        }
        a.setStatus(EmergencyStatus.FALSE_ALARM);
        a.setClosedAt(Instant.now());
        return view(alerts.save(a), false);
    }


    public EmergencyList list() {
        return new EmergencyList(
                alerts.findByStatusInOrderByRaisedAtAsc(OPEN).stream().map(a -> view(a, true)).toList(),
                alerts.findTop10ByStatusInOrderByClosedAtDesc(CLOSED).stream().map(a -> view(a, true)).toList());
    }

    @Transactional
    public EmergencyView updateStatus(Long id, String raw, String staffEmail) {
        EmergencyStatus target;
        try {
            target = EmergencyStatus.valueOf(clean(raw).toUpperCase(Locale.ROOT).replace('-', '_'));
        } catch (IllegalArgumentException e) {
            throw bad("Unknown status.");
        }
        if (target == EmergencyStatus.RAISED) throw bad("Unknown status.");

        EmergencyAlert a = alerts.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Alert not found."));
        if (CLOSED.contains(a.getStatus())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "This alert is already closed.");
        }
        if (target != EmergencyStatus.FALSE_ALARM && target.ordinal() <= a.getStatus().ordinal()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "This alert is already at that step. The list has been refreshed.");
        }

        Instant now = Instant.now();
        String staffName = users.findByEmail(staffEmail).map(User::getName).orElse("Clinic staff");
        switch (target) {
            case ACKNOWLEDGED -> a.setAcknowledgedAt(now);
            case ON_THE_WAY -> a.setOnTheWayAt(now);
            case ARRIVED -> a.setArrivedAt(now);
            case RESOLVED, FALSE_ALARM -> a.setClosedAt(now);
            default -> { }
        }
        if (a.getRespondedBy() == null && target != EmergencyStatus.FALSE_ALARM) a.setRespondedBy(staffName);
        a.setStatus(target);
        return view(alerts.save(a), true);
    }


    private EmergencyAlert findWithKey(Long id, String key) {
        EmergencyAlert a = alerts.findById(id).orElse(null);
        boolean ok = a != null && key != null && MessageDigest.isEqual(
                a.getTrackKey().getBytes(StandardCharsets.UTF_8), key.getBytes(StandardCharsets.UTF_8));
        if (!ok) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Alert not found.");
        return a;
    }

    private void rateLimit(String ip, boolean loggedIn) {
        long now = System.currentTimeMillis();
        if (hits.size() > 5000) {
            hits.entrySet().removeIf(e -> { synchronized (e.getValue()) {
                return e.getValue().isEmpty() || now - e.getValue().peekLast() > WINDOW_MS; } });
        }
        Deque<Long> q = hits.computeIfAbsent(ip == null ? "unknown" : ip, k -> new ArrayDeque<>());
        synchronized (q) {
            while (!q.isEmpty() && now - q.peekFirst() > WINDOW_MS) q.pollFirst();
            if (q.size() >= (loggedIn ? 10 : 8)) {
                throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS,
                        "Too many alerts from this connection. If this is real, call 108 or 112 now.");
            }
            q.addLast(now);
        }
    }

    private static byte[] randomBytes(int n) {
        byte[] b = new byte[n];
        RNG.nextBytes(b);
        return b;
    }

    private static String clean(String s) {
        return s == null ? "" : s.replaceAll("\\p{Cntrl}", " ").replaceAll("\\s+", " ").trim();
    }

    private static ResponseStatusException bad(String msg) {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST, msg);
    }

    private static String statusText(EmergencyStatus s) {
        return switch (s) {
            case RAISED -> "raised";
            case ACKNOWLEDGED -> "acknowledged";
            case ON_THE_WAY -> "on-the-way";
            case ARRIVED -> "arrived";
            case RESOLVED -> "resolved";
            case FALSE_ALARM -> "false-alarm";
        };
    }

    private EmergencyView view(EmergencyAlert a, boolean full) {
        return new EmergencyView(a.getId(), a.getCode(),
                full ? a.getPatientName() : null, full ? a.getPhone() : null,
                a.getLocation(), a.getCategory(), full ? a.getDescription() : null,
                statusText(a.getStatus()), a.getRaisedAt(), a.getAcknowledgedAt(), a.getOnTheWayAt(),
                a.getArrivedAt(), a.getClosedAt(), a.getRespondedBy(),
                a.getReporter() != null, a.isForSomeoneElse());
    }
}
