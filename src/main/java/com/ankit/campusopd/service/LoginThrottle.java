package com.ankit.campusopd.service;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;
import java.time.Duration;
import java.util.concurrent.ConcurrentHashMap;

@Component
public class LoginThrottle {
    private static final int MAX_FAILURES = 5;
    private static final long LOCK_MS = Duration.ofMinutes(15).toMillis();

    private static final class State {
        int failures;
        long lockedUntil;
        long lastFailure;
    }

    private final ConcurrentHashMap<String, State> states = new ConcurrentHashMap<>();

    public void check(String email) {
        State s = states.get(email);
        if (s == null) return;
        synchronized (s) {
            long left = s.lockedUntil - System.currentTimeMillis();
            if (left > 0) {
                long minutes = Math.max(1, left / 60_000 + 1);
                throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS,
                        "Too many wrong attempts. Try again in " + minutes + " minute" + (minutes == 1 ? "" : "s")
                                + " or reset your password.");
            }
        }
    }

    public void fail(String email) {
        long now = System.currentTimeMillis();
        if (states.size() > 5000) {
            states.entrySet().removeIf(e -> now - e.getValue().lastFailure > LOCK_MS && e.getValue().lockedUntil < now);
        }
        State s = states.computeIfAbsent(email, k -> new State());
        synchronized (s) {
            if ((s.lockedUntil != 0 && s.lockedUntil <= now) || (s.lastFailure != 0 && now - s.lastFailure > LOCK_MS)) {
                s.failures = 0;
                s.lockedUntil = 0;
            }
            s.lastFailure = now;
            s.failures++;
            if (s.failures >= MAX_FAILURES) {
                s.lockedUntil = System.currentTimeMillis() + LOCK_MS;
                s.failures = 0;
            }
        }
    }

    public void success(String email) {
        states.remove(email);
    }
}
