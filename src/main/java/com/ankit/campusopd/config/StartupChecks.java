package com.ankit.campusopd.config;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Component;
import java.util.Arrays;

@Component
public class StartupChecks {
    private static final Logger log = LoggerFactory.getLogger(StartupChecks.class);

    private final Environment env;
    private final String jwtSecret;
    private final String staffCode;
    private final boolean devEcho;

    public StartupChecks(Environment env,
                         @Value("${app.jwt.secret:}") String jwtSecret,
                         @Value("${app.staff-code:}") String staffCode,
                         @Value("${app.otp.dev-echo:false}") boolean devEcho) {
        this.env = env;
        this.jwtSecret = jwtSecret == null ? "" : jwtSecret.trim();
        this.staffCode = staffCode == null ? "" : staffCode.trim();
        this.devEcho = devEcho;
    }

    @EventListener(ApplicationReadyEvent.class)
    public void warn() {
        boolean dev = Arrays.asList(env.getActiveProfiles()).contains("dev");

        if (jwtSecret.isEmpty()) {
            log.warn("SECURITY: JWT_SECRET is not set (random key per run). Set it before real use.");
        }
        if (staffCode.isEmpty() || "GEC-STAFF-2026".equals(staffCode)) {
            log.warn("SECURITY: STAFF_CODE is not set, so staff sign-up is switched OFF. Set STAFF_CODE to create staff accounts.");
        }
        if (devEcho) {
            log.warn("SECURITY: OTP dev echo is ON (dev profile). Codes are shown on screen. NEVER run like this on a real server.");
        }
        if (dev) {
            log.warn("DEV PROFILE is active. Do not deploy with it.");
        }
        log.info("Campus OPD is running. Open http://localhost:8080");
    }
}
