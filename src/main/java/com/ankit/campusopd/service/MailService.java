package com.ankit.campusopd.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.mail.MailException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

@Service
public class MailService {
    private static final Logger log = LoggerFactory.getLogger(MailService.class);

    private final JavaMailSender sender;
    private final String from;
    private final boolean devEcho;

    public MailService(ObjectProvider<JavaMailSender> senderProvider,
                       @Value("${app.mail.from:}") String from,
                       @Value("${spring.mail.username:}") String username,
                       @Value("${app.otp.dev-echo:false}") boolean devEcho) {
        this.sender = senderProvider.getIfAvailable();
        this.from = !from.isBlank() ? from : username;
        this.devEcho = devEcho;
    }

    public boolean isConfigured() {
        return sender != null;
    }

    public void sendOtp(String to, String code, String reason, int minutes) {
        if (sender == null) {
            if (!devEcho) {
                log.error("OTP e-mail could not be sent: SMTP is not configured (set SPRING_MAIL_HOST / USERNAME / PASSWORD, "
                        + "or run with the 'dev' profile on your own laptop).");
                throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                        "E-mail sending isn't set up on this server yet. Please contact the administrator.");
            }
            log.warn("=== [DEV PROFILE - no SMTP] OTP ({}): {}  (valid {} min) ===", reason, code, minutes);
            return;
        }
        try {
            SimpleMailMessage m = new SimpleMailMessage();
            if (!from.isBlank()) m.setFrom(from);
            m.setTo(to);
            m.setSubject("Your Campus OPD verification code");
            m.setText("Hello,\n\n"
                    + "Your verification code for " + reason + " is:\n\n"
                    + "    " + code + "\n\n"
                    + "It is valid for " + minutes + " minutes. Never share this code with anyone.\n"
                    + "If you did not request it, you can safely ignore this e-mail.\n\n"
                    + "Campus OPD & Health Clinic");
            sender.send(m);
        } catch (MailException e) {
            log.error("Could not send OTP e-mail to {}: {}", to, e.getMessage());
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                    "We couldn't send the verification e-mail right now. Please try again in a minute.");
        }
    }
}
