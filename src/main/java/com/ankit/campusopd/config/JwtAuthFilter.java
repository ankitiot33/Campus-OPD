package com.ankit.campusopd.config;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;
import java.io.IOException;
import java.time.Instant;
import java.util.Date;
import java.util.List;

public class JwtAuthFilter extends OncePerRequestFilter {
    private final JwtService jwtService;
    private final UserDirectory directory;

    public JwtAuthFilter(JwtService jwtService, UserDirectory directory) {
        this.jwtService = jwtService;
        this.directory = directory;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response,
                                    FilterChain chain) throws ServletException, IOException {
        String header = request.getHeader("Authorization");
        if (header != null && header.startsWith("Bearer ") && header.length() < 2048) {
            try {
                Claims claims = jwtService.parse(header.substring(7));
                String email = claims.getSubject();
                UserDirectory.Snapshot user = email == null ? null : directory.find(email);
                if (user != null && stillValid(claims.getIssuedAt(), user.tokensValidAfter())) {
                    var auth = new UsernamePasswordAuthenticationToken(
                            user.email(), null, List.of(new SimpleGrantedAuthority("ROLE_" + user.role().name())));
                    SecurityContextHolder.getContext().setAuthentication(auth);
                }
            } catch (JwtException | IllegalArgumentException e) {
            }
        }
        chain.doFilter(request, response);
    }

    private static boolean stillValid(Date issuedAt, Instant validAfter) {
        if (validAfter == null) return true;
        return issuedAt != null && !issuedAt.toInstant().isBefore(validAfter);
    }
}
