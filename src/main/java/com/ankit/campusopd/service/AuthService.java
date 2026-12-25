package com.ankit.campusopd.service;

import com.ankit.campusopd.config.JwtService;
import com.ankit.campusopd.config.UserDirectory;
import com.ankit.campusopd.dto.Dtos.*;
import com.ankit.campusopd.model.Role;
import com.ankit.campusopd.model.User;
import com.ankit.campusopd.repository.UserRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Pattern;

@Service
public class AuthService {
    private static final Pattern EMAIL = Pattern.compile("^[A-Za-z0-9._%+\\-]+@[A-Za-z0-9.\\-]+\\.[A-Za-z]{2,}$");
    private static final Set<String> OTP_LOGIN_PURPOSES = Set.of("signup", "login");
    private static final Set<String> OTP_ALL_PURPOSES = Set.of("signup", "login", "reset");
    private static final String RETIRED_STAFF_CODE = "GEC-STAFF-2026";
    private static final String STAFF_CODE_KEY = "server|staff-code";
    private static final Set<String> COMMON_PASSWORDS = Set.of(
            "password1", "password12", "password123", "password@123", "password@1", "passw0rd1", "qwerty123",
            "qwerty@123", "welcome1", "welcome123", "welcome@123", "admin123", "admin@123", "abcd1234", "abc12345",
            "iloveyou1", "letmein123", "india@123", "india123", "college123", "student123", "student@123",
            "12345678", "123456789", "1234567890", "pass@123", "test@1234", "khagaria1", "gec@12345");

    private final UserRepository users;
    private final PasswordEncoder encoder;
    private final JwtService jwt;
    private final OtpService otp;
    private final LoginThrottle throttle;
    private final GoogleAuthService google;
    private final AuditService audit;
    private final UserDirectory directory;
    private final TwoFactorService twoFactor;
    private final String staffCode;

    public AuthService(UserRepository users, PasswordEncoder encoder, JwtService jwt, OtpService otp,
                       LoginThrottle throttle, GoogleAuthService google, AuditService audit, UserDirectory directory,
                       TwoFactorService twoFactor,
                       @Value("${app.staff-code:}") String staffCode) {
        this.users = users;
        this.encoder = encoder;
        this.jwt = jwt;
        this.otp = otp;
        this.throttle = throttle;
        this.google = google;
        this.audit = audit;
        this.directory = directory;
        this.twoFactor = twoFactor;
        this.staffCode = staffCode == null ? "" : staffCode.trim();
    }

    private boolean staffSignupOpen() {
        return !staffCode.isEmpty() && !RETIRED_STAFF_CODE.equals(staffCode);
    }

    public OtpSent register(RegisterRequest req) {
        String name = clean(req.name());
        String email = normEmail(req.email());
        String password = req.password() == null ? "" : req.password();

        if (name.length() < 2 || name.length() > 80) {
            throw bad("Please enter your full name (2 to 80 characters).");
        }
        requireEmail(email);
        requirePassword(password, email);

        Role role = parseRole(req.role());
        if (role == Role.STAFF) {
            if (!staffSignupOpen()) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                        "Staff sign-up is switched off on this server. Ask the administrator.");
            }
            try {
                throttle.check(STAFF_CODE_KEY);
            } catch (ResponseStatusException locked) {
                throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS,
                        "Too many wrong staff codes were tried. Staff sign-up is paused for a few minutes.");
            }
            if (!sameSecret(staffCode, req.staffCode())) {
                throttle.fail(STAFF_CODE_KEY);
                audit.record("anonymous", "AUTH_STAFFCODE_FAIL", null, "Wrong staff code used for sign-up");
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, "That staff access code is not valid.");
            }
            throttle.success(STAFF_CODE_KEY);
        }

        User u = users.findByEmail(email).orElse(null);
        if (u != null && u.isEmailVerified()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "That e-mail is already registered. Try logging in instead.");
        }
        if (u == null) u = new User();
        u.setName(name);
        u.setEmail(email);
        u.setPasswordHash(encoder.encode(password));
        u.setRole(role);
        u.setEmailVerified(false);
        users.save(u);
        directory.evict(email);

        return otp.issue(email, "signup", "creating your account", null);
    }

    public OtpSent login(LoginRequest req) {
        String email = normEmail(req.email());
        String password = req.password() == null ? "" : req.password();
        if (email.isEmpty() || password.isEmpty()) throw bad("Enter your e-mail and password.");

        throttle.check(email);
        User u = users.findByEmail(email).orElse(null);
        boolean tooLong = password.getBytes(StandardCharsets.UTF_8).length > 72;
        if (u == null || u.getPasswordHash() == null || tooLong || !encoder.matches(password, u.getPasswordHash())) {
            throttle.fail(email);
            if (u != null && u.getRole() == Role.STAFF) {
                audit.record(email, "AUTH_LOGIN_FAIL", null, "Wrong password for a staff account");
            }
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED,
                    "Incorrect e-mail or password. If you signed up with Google, use \"Continue with Google\".");
        }
        throttle.success(email);
        requireRoleMatch(u, req.role());
        OtpSent sent = otp.issue(email, "login", "signing in", null);
        return twoFactor.required(u) ? sent.withTotpRequired(true) : sent;
    }

    public AuthResponse verifyOtp(OtpVerifyRequest req) {
        String email = normEmail(req.email());
        String purpose = req.purpose() == null ? "" : req.purpose().toLowerCase(Locale.ROOT);
        if (!OTP_LOGIN_PURPOSES.contains(purpose)) throw bad("Unknown verification type.");

        User u = users.findByEmail(email).orElse(null);
        if (u == null) throw bad("That code has expired. Request a new one.");
        if ("signup".equals(purpose) && u.isEmailVerified()) throw bad("That code has expired. Request a new one.");
        boolean totpNeeded = "login".equals(purpose) && twoFactor.required(u);
        if (totpNeeded && (req.totp() == null || req.totp().isBlank()) && otp.ticketMatches(email, purpose, req.ticket())) {
            throw new ResponseStatusException(HttpStatus.PRECONDITION_REQUIRED, "Enter the code from your authenticator app.");
        }
        otp.verify(email, purpose, req.code(), req.ticket());
        if (totpNeeded) twoFactor.verifyLogin(u, req.totp());

        if (!u.isEmailVerified()) {
            u.setEmailVerified(true);
            users.save(u);
        }
        if (u.getRole() == Role.STAFF) audit.record(email, "AUTH_LOGIN", null, "Staff signed in");
        return new AuthResponse(jwt.generateToken(u), UserResponse.of(u));
    }

    public OtpSent resend(OtpResendRequest req) {
        String email = normEmail(req.email());
        String purpose = req.purpose() == null ? "" : req.purpose().toLowerCase(Locale.ROOT);
        if (!OTP_ALL_PURPOSES.contains(purpose)) throw bad("Unknown verification type.");

        User u = users.findByEmail(email).orElse(null);
        boolean needsTicket = OtpService.TICKET_PURPOSES.contains(purpose);
        boolean eligible = u != null && (!"signup".equals(purpose) || !u.isEmailVerified())
                && (!needsTicket || otp.ticketMatches(email, purpose, req.ticket()));
        if (!eligible) {
            return new OtpSent(true, email, OtpService.mask(email), purpose, 600, 30, null,
                    needsTicket ? OtpService.randomHex(16) : null);
        }
        return otp.issue(email, purpose, reasonFor(purpose), req.ticket());
    }

    public OtpSent forgot(ForgotRequest req) {
        String email = normEmail(req.email());
        requireEmail(email);
        User u = users.findByEmail(email).orElse(null);
        if (u == null) {
            return new OtpSent(true, email, OtpService.mask(email), "reset", 600, 30, null, null);
        }
        return otp.issue(email, "reset", "resetting your password", null);
    }

    public void reset(ResetRequest req) {
        String email = normEmail(req.email());
        String newPassword = req.newPassword() == null ? "" : req.newPassword();
        requirePassword(newPassword, email);

        User u = users.findByEmail(email).orElse(null);
        if (u == null) throw bad("That code has expired. Request a new one.");
        otp.verify(email, "reset", req.code(), null);

        u.setPasswordHash(encoder.encode(newPassword));
        u.setEmailVerified(true);
        u.setTokensValidAfter(Instant.now().truncatedTo(ChronoUnit.SECONDS));
        users.save(u);
        directory.evict(email);
        throttle.success(email);
        if (u.getRole() == Role.STAFF) audit.record(email, "AUTH_PASSWORD_RESET", null, "Staff password was reset");
    }

    public void signOutEverywhere(String email) {
        User u = users.findByEmail(email)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Please sign in again."));
        u.setTokensValidAfter(Instant.now().truncatedTo(ChronoUnit.SECONDS).plusSeconds(1));
        users.save(u);
        directory.evict(email);
    }

    public AuthResponse google(GoogleRequest req) {
        GoogleAuthService.GoogleProfile p = google.verify(req.credential());
        Role wanted = parseRole(req.role());

        User u = users.findByEmail(p.email()).orElse(null);
        if (u == null) {
            if (wanted == Role.STAFF) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                        "Staff accounts can't be created with Google. Create one with e-mail and the staff access code.");
            }
            u = new User();
            u.setName(p.name().length() > 80 ? p.name().substring(0, 80) : p.name());
            u.setEmail(p.email());
            u.setRole(Role.PATIENT);
        } else {
            requireRoleMatch(u, req.role());
            if (twoFactor.required(u)) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                        "This staff account uses an authenticator app. Please sign in with your e-mail and password.");
            }
        }
        if (!u.isEmailVerified()) u.setPasswordHash(null);
        u.setEmailVerified(true);
        users.save(u);
        if (u.getRole() == Role.STAFF) audit.record(u.getEmail(), "AUTH_LOGIN", null, "Staff signed in with Google");
        return new AuthResponse(jwt.generateToken(u), UserResponse.of(u));
    }

    public UserResponse me(String email) {
        User u = users.findByEmail(email)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Please sign in again."));
        return UserResponse.of(u);
    }

    private static void requireRoleMatch(User u, String requestedRole) {
        if (requestedRole == null || requestedRole.isBlank()) return;
        Role wanted = parseRole(requestedRole);
        if (u.getRole() != wanted) {
            String actual = u.getRole() == Role.STAFF ? "a staff" : "a student";
            String tab = u.getRole() == Role.STAFF ? "Staff" : "Student";
            throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                    "This is " + actual + " account. Switch to the " + tab + " tab to sign in.");
        }
    }

    private static Role parseRole(String r) {
        return "staff".equalsIgnoreCase(r == null ? "" : r.trim()) ? Role.STAFF : Role.PATIENT;
    }

    private static String reasonFor(String purpose) {
        return switch (purpose) {
            case "signup" -> "creating your account";
            case "reset" -> "resetting your password";
            default -> "signing in";
        };
    }

    private static void requireEmail(String email) {
        if (email.length() > 120 || !EMAIL.matcher(email).matches()) {
            throw bad("Please enter a valid e-mail address.");
        }
    }

    private static void requirePassword(String p, String email) {
        if (p.length() < 8 || p.chars().noneMatch(Character::isUpperCase) || p.chars().noneMatch(Character::isDigit)) {
            throw bad("Password needs 8 or more characters, one uppercase letter and one number.");
        }
        String lower = p.toLowerCase(Locale.ROOT);
        String local = email == null || !email.contains("@") ? "" : email.substring(0, email.indexOf('@')).toLowerCase(Locale.ROOT);
        if (COMMON_PASSWORDS.contains(lower) || (local.length() >= 4 && lower.contains(local))) {
            throw bad("That password is too easy to guess. Choose something less common that doesn't contain your e-mail name.");
        }
        if (p.length() > 64 || p.getBytes(StandardCharsets.UTF_8).length > 72) throw bad("Password can be at most 64 characters.");
    }

    private static boolean sameSecret(String expected, String given) {
        if (given == null) return false;
        return MessageDigest.isEqual(expected.getBytes(StandardCharsets.UTF_8), given.trim().getBytes(StandardCharsets.UTF_8));
    }

    private static String normEmail(String s) {
        return s == null ? "" : s.trim().toLowerCase(Locale.ROOT);
    }

    private static String clean(String s) {
        return s == null ? "" : s.trim().replaceAll("\\s+", " ");
    }

    private static ResponseStatusException bad(String msg) {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST, msg);
    }
}
