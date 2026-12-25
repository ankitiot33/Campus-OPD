package com.ankit.campusopd.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import com.ankit.campusopd.model.EmergencyStatus;
import com.ankit.campusopd.repository.AuditRepository;
import com.ankit.campusopd.repository.EmergencyRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;
import java.time.Duration;
import java.time.Instant;
import java.util.List;

@Configuration
@EnableScheduling
public class Maintenance {
    private static final Logger log = LoggerFactory.getLogger(Maintenance.class);

    private final TokenService tokenService;
    private final OtpService otpService;
    private final EmergencyRepository emergencies;
    private final AuditRepository auditRepo;
    private final int emergencyDays;
    private final int auditDays;

    public Maintenance(TokenService tokenService, OtpService otpService,
                       EmergencyRepository emergencies, AuditRepository auditRepo,
                       @Value("${app.retention.emergency-days:90}") int emergencyDays,
                       @Value("${app.retention.audit-days:365}") int auditDays) {
        this.tokenService = tokenService;
        this.otpService = otpService;
        this.emergencies = emergencies;
        this.auditRepo = auditRepo;
        this.emergencyDays = Math.max(7, emergencyDays);
        this.auditDays = Math.max(30, auditDays);
    }

    @Scheduled(initialDelay = 30_000, fixedDelay = 1_800_000)
    public void housekeeping() {
        try {
            tokenService.expireStaleNow();
            otpService.purgeExpired();
            int wiped = emergencies.anonymiseClosedBefore(
                    List.of(EmergencyStatus.RESOLVED, EmergencyStatus.FALSE_ALARM),
                    Instant.now().minus(Duration.ofDays(emergencyDays)));
            int old = auditRepo.deleteOlderThan(Instant.now().minus(Duration.ofDays(auditDays)));
            if (wiped > 0 || old > 0) log.info("Retention: anonymised {} old emergency alert(s), deleted {} old audit row(s)", wiped, old);
        } catch (Exception e) {
            log.warn("Housekeeping failed (will retry): {}", e.toString());
        }
    }
}
