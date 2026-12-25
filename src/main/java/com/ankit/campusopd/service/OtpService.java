package com.ankit.campusopd.service;

import com.ankit.campusopd.config.JwtService;
import com.ankit.campusopd.dto.Dtos.OtpSent;
import com.ankit.campusopd.model.OtpChallenge;
import com.ankit.campusopd.repository.OtpRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.HexFormat;
import java.util.Set;

@Service
public class OtpService {
    private static final SecureRandom RNG = new SecureRandom();
    public static final Set<String> TICKET_PURPOSES = Set.of("signup", "login");

    private final OtpRepository repo;
    private final MailService mail;
    private final byte[] hmacKey;
    private final boolean devEcho;
    private final int ttlMinutes;
    private final int maxAttempts;
    private final int cooldownSeconds;
    private final int maxPerHour;

    public OtpService(OtpRepository repo, MailService mail, JwtService jwt,
                      @Value("${app.otp.dev-echo:false}") boolean devEcho,
                      @Value("${app.otp.ttl-minutes:10}") int ttlMinutes,
                      @Value("${app.otp.max-attempts:5}") int maxAttempts,
                      @Value("${app.otp.resend-cooldown-seconds:30}") int cooldownSeconds,
                      @Value("${app.otp.max-per-hour:6}") int maxPerHour) {
        this.repo = repo;
        this.mail = mail;
        this.hmacKey = jwt.otpKey();
        this.devEcho = devEcho;
        this.ttlMinutes = ttlMinutes;
        this.maxAttempts = maxAttempts;
        this.cooldownSeconds = cooldownSeconds;
        this.maxPerHour = maxPerHour;
    }

    public OtpSent issue(String email, String purpose, String reason, String ticket) {
        Instant now = Instant.now();

        OtpChallenge last = repo.findFirstByEmailAndPurposeAndConsumedFalseOrderByIdDesc(email, purpose).orElse(null);
        if (last != null) {
            long wait = Duration.between(now, last.getCreatedAt().plusSeconds(cooldownSeconds)).getSeconds();
            if (wait > 0) {
                throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS,
                        "Please wait " + (wait + 1) + " seconds before asking for another code.");
            }
        }
        if (repo.countByEmailAndPurposeAndCreatedAtAfter(email, purpose, now.minus(Duration.ofHours(1))) >= maxPerHour) {
            throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS,
                    "Too many codes requested for this e-mail. Please try again in an hour.");
        }

        for (OtpChallenge old : repo.findByEmailAndPurposeAndConsumedFalse(email, purpose)) {
            old.setConsumed(true);
            repo.save(old);
        }

        String newTicket = null;
        if (TICKET_PURPOSES.contains(purpose)) {
            newTicket = (ticket != null && ticket.matches("[0-9a-f]{32}")) ? ticket : randomHex(16);
        }
        String code = String.format("%06d", RNG.nextInt(1_000_000));
        OtpChallenge c = new OtpChallenge();
        c.setEmail(email);
        c.setPurpose(purpose);
        c.setCodeHash(mac("code|" + email + "|" + purpose + "|" + code));
        c.setTicketHash(newTicket == null ? null : mac("ticket|" + email + "|" + purpose + "|" + newTicket));
        c.setCreatedAt(now);
        c.setExpiresAt(now.plus(Duration.ofMinutes(ttlMinutes)));
        repo.save(c);

        try {
            mail.sendOtp(email, code, reason, ttlMinutes);
        } catch (RuntimeException e) {
            repo.markConsumed(c.getId());
            throw e;
        }

        String echo = (!mail.isConfigured() && devEcho) ? code : null;
        return new OtpSent(true, email, mask(email), purpose, ttlMinutes * 60, cooldownSeconds, echo, newTicket);
    }

    public boolean ticketMatches(String email, String purpose, String ticket) {
        if (ticket == null || !ticket.matches("[0-9a-f]{32}")) return false;
        OtpChallenge last = repo.findFirstByEmailAndPurposeOrderByIdDesc(email, purpose).orElse(null);
        return last != null && last.getTicketHash() != null && MessageDigest.isEqual(
                mac("ticket|" + email + "|" + purpose + "|" + ticket).getBytes(StandardCharsets.UTF_8),
                last.getTicketHash().getBytes(StandardCharsets.UTF_8));
    }

    @Transactional
    public void purgeExpired() {
        repo.deleteAll(repo.findByExpiresAtBefore(Instant.now().minus(Duration.ofDays(1))));
    }

    public void forget(String email) {
        repo.deleteAllForEmail(email);
    }

    @Transactional(noRollbackFor = ResponseStatusException.class)
    public void verify(String email, String purpose, String code, String ticket) {
        String cleaned = code == null ? "" : code.trim();
        OtpChallenge c = repo.findFirstByEmailAndPurposeAndConsumedFalseOrderByIdDesc(email, purpose).orElse(null);

        if (c == null || c.getExpiresAt().isBefore(Instant.now())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "That code has expired. Request a new one.");
        }
        if (TICKET_PURPOSES.contains(purpose)) {
            boolean ticketOk = ticket != null && c.getTicketHash() != null && ticket.matches("[0-9a-f]{32}")
                    && MessageDigest.isEqual(
                    mac("ticket|" + email + "|" + purpose + "|" + ticket).getBytes(StandardCharsets.UTF_8),
                    c.getTicketHash().getBytes(StandardCharsets.UTF_8));
            if (!ticketOk) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                        "That code has expired. Please start again from the sign-in page.");
            }
        }
        int triedBefore = c.getAttempts();
        if (repo.countAttempt(c.getId(), maxAttempts) == 0) {
            repo.markConsumed(c.getId());
            throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS,
                    "Too many wrong attempts. Request a new code.");
        }
        boolean ok = cleaned.matches("\\d{6}") && MessageDigest.isEqual(
                mac("code|" + email + "|" + purpose + "|" + cleaned).getBytes(StandardCharsets.UTF_8),
                c.getCodeHash().getBytes(StandardCharsets.UTF_8));
        if (!ok) {
            int left = maxAttempts - (triedBefore + 1);
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    left > 0 ? "Incorrect code. " + left + " attempt" + (left == 1 ? "" : "s") + " left."
                             : "Too many wrong attempts. Request a new code.");
        }
        repo.markConsumed(c.getId());
    }

    private String mac(String data) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(hmacKey, "HmacSHA256"));
            return HexFormat.of().formatHex(mac.doFinal(data.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception e) {
            throw new IllegalStateException("HMAC unavailable", e);
        }
    }

    public static String randomHex(int bytes) {
        byte[] b = new byte[bytes];
        RNG.nextBytes(b);
        return HexFormat.of().formatHex(b);
    }

    public static String mask(String email) {
        int at = email.indexOf('@');
        if (at <= 1) return email;
        return email.charAt(0) + "*".repeat(Math.min(at - 1, 6)) + email.substring(at);
    }
}
