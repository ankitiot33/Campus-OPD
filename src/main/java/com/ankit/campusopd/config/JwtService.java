package com.ankit.campusopd.config;

import com.ankit.campusopd.model.User;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import javax.crypto.Mac;
import javax.crypto.SecretKey;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.util.Date;
import java.util.HexFormat;
import java.util.Set;
import java.util.UUID;

@Service
public class JwtService {
    private static final Logger log = LoggerFactory.getLogger(JwtService.class);
    public static final String ISSUER = "campus-opd";
    private static final Set<String> KNOWN_PUBLIC_SECRETS = Set.of("change-this-to-a-long-random-secret-key-min-32-chars");

    private final SecretKey key;
    private final byte[] otpKey;
    private final byte[] boxKey;
    private final boolean ephemeral;
    private final long expirationMs;

    public JwtService(@Value("${app.jwt.secret:}") String secret,
                      @Value("${app.jwt.expiration-ms:28800000}") long expirationMs) {
        String s = secret == null ? "" : secret.trim();
        boolean generated = false;
        if (s.isEmpty() || KNOWN_PUBLIC_SECRETS.contains(s)) {
            generated = true;
            byte[] random = new byte[32];
            new SecureRandom().nextBytes(random);
            s = HexFormat.of().formatHex(random);
            log.warn("SECURITY: JWT_SECRET is not set. A random key was generated for this run, so everyone is signed out "
                    + "whenever the server restarts. Set the JWT_SECRET environment variable (32+ random characters) for real use.");
        } else if (s.getBytes(StandardCharsets.UTF_8).length < 32) {
            throw new IllegalStateException("app.jwt.secret (environment variable JWT_SECRET) must be at least 32 characters long.");
        }
        byte[] master = s.getBytes(StandardCharsets.UTF_8);
        this.key = Keys.hmacShaKeyFor(derive(master, "campus-opd/jwt"));
        this.otpKey = derive(master, "campus-opd/otp");
        this.boxKey = derive(master, "campus-opd/box");
        this.ephemeral = generated;
        this.expirationMs = Math.max(60_000L, expirationMs);
    }

    public byte[] otpKey() {
        return otpKey.clone();
    }

    public byte[] boxKey() {
        return boxKey.clone();
    }

    public boolean isEphemeralKey() {
        return ephemeral;
    }

    public String generateToken(User user) {
        Date now = new Date();
        return Jwts.builder()
                .issuer(ISSUER)
                .id(UUID.randomUUID().toString())
                .subject(user.getEmail())
                .claim("role", user.getRole().name())
                .issuedAt(now)
                .expiration(new Date(now.getTime() + expirationMs))
                .signWith(key)
                .compact();
    }

    public Claims parse(String token) {
        return Jwts.parser().requireIssuer(ISSUER).verifyWith(key).build().parseSignedClaims(token).getPayload();
    }

    private static byte[] derive(byte[] master, String label) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(master, "HmacSHA256"));
            return mac.doFinal(label.getBytes(StandardCharsets.UTF_8));
        } catch (Exception e) {
            throw new IllegalStateException("HMAC unavailable", e);
        }
    }
}
