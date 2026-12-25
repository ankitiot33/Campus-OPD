package com.ankit.campusopd.controller;

import com.ankit.campusopd.dto.Dtos.*;
import com.ankit.campusopd.service.AuthService;
import com.ankit.campusopd.service.GoogleAuthService;
import com.ankit.campusopd.service.MailService;
import com.ankit.campusopd.service.OpdHours;
import com.ankit.campusopd.service.TriageService;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import java.util.Map;

@RestController
@RequestMapping("/api/auth")
public class AuthController {
    private final AuthService auth;
    private final GoogleAuthService google;
    private final MailService mail;
    private final OpdHours hours;
    private final CollegeInfo college;
    private final TriageService triage;
    private final String emergencyPhone;

    public AuthController(AuthService auth, GoogleAuthService google, MailService mail, OpdHours hours,
                          TriageService triage,
                          @Value("${app.emergency.campus-phone:}") String emergencyPhone,
                          @Value("${app.college.name:}") String name,
                          @Value("${app.college.address:}") String address,
                          @Value("${app.college.phone:}") String phone,
                          @Value("${app.college.email:}") String email) {
        this.auth = auth;
        this.google = google;
        this.mail = mail;
        this.hours = hours;
        this.triage = triage;
        this.emergencyPhone = emergencyPhone;
        this.college = new CollegeInfo(name, address, phone, email);
    }

    @GetMapping("/config")
    public AppConfig config() {
        return new AppConfig(google.clientId(), !mail.isConfigured(), college, hours.describe(), hours.isEnforced(),
                triage.isAiEnabled(), emergencyPhone);
    }

    @PostMapping("/register")
    public OtpSent register(@RequestBody RegisterRequest req) {
        return auth.register(req);
    }

    @PostMapping("/login")
    public OtpSent login(@RequestBody LoginRequest req) {
        return auth.login(req);
    }

    @PostMapping("/verify-otp")
    public AuthResponse verifyOtp(@RequestBody OtpVerifyRequest req) {
        return auth.verifyOtp(req);
    }

    @PostMapping("/resend-otp")
    public OtpSent resend(@RequestBody OtpResendRequest req) {
        return auth.resend(req);
    }

    @PostMapping("/forgot")
    public OtpSent forgot(@RequestBody ForgotRequest req) {
        return auth.forgot(req);
    }

    @PostMapping("/reset")
    public Map<String, String> reset(@RequestBody ResetRequest req) {
        auth.reset(req);
        return Map.of("message", "Password updated. You can log in now.");
    }

    @PostMapping("/google")
    public AuthResponse google(@RequestBody GoogleRequest req) {
        return auth.google(req);
    }

    @PostMapping("/logout-all")
    public Map<String, String> logoutAll(Authentication authentication) {
        auth.signOutEverywhere(authentication.getName());
        return Map.of("message", "Signed out everywhere.");
    }

    @GetMapping("/me")
    public UserResponse me(Authentication authentication) {
        return auth.me(authentication.getName());
    }
}
