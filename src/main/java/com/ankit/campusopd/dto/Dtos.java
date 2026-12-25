package com.ankit.campusopd.dto;

import com.ankit.campusopd.model.Prescription;
import com.ankit.campusopd.model.User;
import java.time.Instant;
import java.util.List;

public class Dtos {

    public record RegisterRequest(String name, String email, String password, String role, String staffCode) {}

    public record LoginRequest(String email, String password, String role) {}

    public record OtpVerifyRequest(String email, String code, String purpose, String ticket, String totp) {}

    public record OtpResendRequest(String email, String purpose, String ticket) {}

    public record ForgotRequest(String email) {}

    public record ResetRequest(String email, String code, String newPassword) {}

    public record GoogleRequest(String credential, String role) {}

    public record UserResponse(Long id, String name, String email, String role) {
        public static UserResponse of(User u) {
            return new UserResponse(u.getId(), u.getName(), u.getEmail(), u.getRole().name().toLowerCase());
        }
    }

    public record AuthResponse(String token, UserResponse user) {}

    public record OtpSent(boolean otpRequired, String email, String maskedEmail, String purpose,
                          int expiresInSeconds, int resendAfterSeconds, String devCode, String ticket, boolean totpRequired) {
        public OtpSent(boolean otpRequired, String email, String maskedEmail, String purpose,
                       int expiresInSeconds, int resendAfterSeconds, String devCode, String ticket) {
            this(otpRequired, email, maskedEmail, purpose, expiresInSeconds, resendAfterSeconds, devCode, ticket, false);
        }

        public OtpSent withTotpRequired(boolean required) {
            return new OtpSent(otpRequired, email, maskedEmail, purpose, expiresInSeconds, resendAfterSeconds, devCode, ticket, required);
        }
    }

    public record TwoFactorStatus(boolean enabled, boolean available) {}
    public record TwoFactorSetup(String secret, String otpauthUri) {}
    public record TwoFactorCode(String code) {}
    public record TwoFactorEnabled(List<String> recoveryCodes) {}

    public record AuditVerifyResult(boolean ok, int checked, Long brokenAtId, String message) {}

    public record CollegeInfo(String name, String address, String phone, String email) {}

    public record DeleteAccountRequest(String password, String confirmEmail) {}

    public record AppConfig(String googleClientId, boolean devMode, CollegeInfo college,
                            String opdHours, boolean enforceHours, boolean aiEnabled, String emergencyPhone) {}

    public record AiTriageRequest(String symptoms) {}

    public record AiTriageResponse(String department, String urgency, String advice, String source) {}

    public record EmergencyRequest(String patientName, String phone, String location, String category,
                                   String description, Boolean forSomeoneElse) {}

    public record EmergencyView(Long id, String code, String patientName, String phone, String location,
                                String category, String description, String status, Instant raisedAt,
                                Instant acknowledgedAt, Instant onTheWayAt, Instant arrivedAt, Instant closedAt,
                                String respondedBy, boolean linkedAccount, boolean forSomeoneElse) {}

    public record EmergencyCreated(EmergencyView alert, String trackKey) {}

    public record EmergencyList(List<EmergencyView> active, List<EmergencyView> recent) {}

    public record EmergencyStatusRequest(String status) {}

    public record TokenRequest(String department) {}

    public record TokenResponse(Long id, String tokenNumber, String patientName, String department,
                                String status, Instant issuedAt, Instant calledAt, Instant completedAt,
                                Integer position, Integer estimatedWaitMinutes, String nowServing) {}

    public record QueueResponse(List<TokenResponse> waiting, List<TokenResponse> inProgress,
                                List<TokenResponse> completed, long completedToday) {}

    public record CompleteRequest(String doctorName, String diagnosis, String medicines,
                                  String dosageInstructions, String remarks) {}

    public record PrescriptionResponse(Long id, String doctorName, String department, String diagnosis,
                                       String medicines, String dosageInstructions, String remarks, Instant date) {
        public static PrescriptionResponse of(Prescription p) {
            return new PrescriptionResponse(p.getId(), p.getDoctorName(), p.getDepartment(), p.getDiagnosis(),
                    p.getMedicines(), p.getDosageInstructions(), p.getRemarks(), p.getDate());
        }
    }

    public record DeptCountResponse(String department, long waiting) {}

    public record DeptServing(String department, String code, String nowServing, List<String> next, long waiting) {}

    public record PublicStats(long waitingNow, long servedToday, int departments, boolean open, String hours,
                              List<DeptCountResponse> byDepartment, Instant serverTime,
                              String opensAt, String closesAt, List<String> openDays, boolean enforced,
                              List<DeptServing> serving) {}

    public record DeptInsight(String department, int issued, int waiting, int completed,
                              Double avgWaitMinutes, Double avgConsultMinutes) {}

    public record DayCount(String date, long count) {}

    public record InsightsResponse(int issued, int completed, int waiting, int inProgress, int skipped, int cancelled,
                                   Double avgWaitMinutes, Double avgConsultMinutes, int busiestHour,
                                   List<Integer> hourly, List<DeptInsight> departments, List<DayCount> week) {}

    public record AuditView(Long id, String actor, String action, String target, String detail, Instant at) {}
}
