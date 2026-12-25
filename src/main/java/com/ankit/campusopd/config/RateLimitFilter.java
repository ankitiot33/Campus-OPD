package com.ankit.campusopd.config;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.web.filter.OncePerRequestFilter;
import java.io.IOException;
import java.util.concurrent.ConcurrentHashMap;

public class RateLimitFilter extends OncePerRequestFilter {
    private static final class Window {
        long start;
        int count;
    }

    private final int authPerMinute;
    private final int registerPerMinute;
    private final ConcurrentHashMap<String, Window> windows = new ConcurrentHashMap<>();

    public RateLimitFilter(int authPerMinute, int registerPerMinute) {
        this.authPerMinute = Math.max(1, authPerMinute);
        this.registerPerMinute = Math.max(1, registerPerMinute);
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        String path = request.getRequestURI();
        return !("POST".equals(request.getMethod()) && path.startsWith("/api/auth/"));
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response,
                                    FilterChain chain) throws ServletException, IOException {
        boolean register = request.getRequestURI().startsWith("/api/auth/register");
        int limit = register ? registerPerMinute : authPerMinute;
        String key = request.getRemoteAddr() + (register ? "|register" : "|auth");
        long now = System.currentTimeMillis();

        if (windows.size() > 20_000) {
            windows.entrySet().removeIf(e -> now - e.getValue().start > 60_000);
        }
        Window w = windows.computeIfAbsent(key, k -> new Window());
        boolean blocked;
        long retryAfter;
        synchronized (w) {
            if (now - w.start >= 60_000) {
                w.start = now;
                w.count = 0;
            }
            w.count++;
            blocked = w.count > limit;
            retryAfter = Math.max(1, (60_000 - (now - w.start)) / 1000 + 1);
        }
        if (blocked) {
            response.setStatus(429);
            response.setHeader("Retry-After", String.valueOf(retryAfter));
            response.setContentType("application/json");
            response.setCharacterEncoding("UTF-8");
            response.getWriter().write("{\"status\":429,\"message\":\"Too many requests from this connection. Please wait a minute and try again.\"}");
            return;
        }
        chain.doFilter(request, response);
    }
}
