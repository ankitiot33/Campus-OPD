package com.ankit.campusopd.config;

import com.ankit.campusopd.model.Role;
import com.ankit.campusopd.repository.UserRepository;
import org.springframework.stereotype.Component;
import java.time.Instant;
import java.util.concurrent.ConcurrentHashMap;

@Component
public class UserDirectory {
    public record Snapshot(String email, Role role, Instant tokensValidAfter, long loadedAt) {}

    private static final long TTL_MS = 15_000;
    private static final int MAX_ENTRIES = 10_000;

    private final UserRepository users;
    private final ConcurrentHashMap<String, Snapshot> cache = new ConcurrentHashMap<>();

    public UserDirectory(UserRepository users) {
        this.users = users;
    }

    public Snapshot find(String email) {
        long now = System.currentTimeMillis();
        Snapshot s = cache.get(email);
        if (s != null && now - s.loadedAt() < TTL_MS) return s;
        if (cache.size() > MAX_ENTRIES) cache.clear();
        Snapshot fresh = users.findByEmail(email)
                .map(u -> new Snapshot(u.getEmail(), u.getRole(), u.getTokensValidAfter(), now))
                .orElse(null);
        if (fresh == null) cache.remove(email);
        else cache.put(email, fresh);
        return fresh;
    }

    public void evict(String email) {
        if (email != null) cache.remove(email);
    }
}
