package com.ankit.campusopd.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import java.time.Instant;

@Entity
@Table(name = "otp_challenges", indexes = @Index(name = "idx_otp_email_purpose", columnList = "email,purpose"))
@Getter
@Setter
public class OtpChallenge {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 160)
    private String email;

    @Column(nullable = false, length = 16)
    private String purpose;

    @Column(nullable = false, length = 64)
    private String codeHash;

    @Column(nullable = false)
    private Instant createdAt;

    @Column(nullable = false)
    private Instant expiresAt;

    @Column(length = 64)
    private String ticketHash;

    private int attempts = 0;

    private boolean consumed = false;
}
