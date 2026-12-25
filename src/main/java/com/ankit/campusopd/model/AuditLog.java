package com.ankit.campusopd.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import java.time.Instant;

@Entity
@Table(name = "audit_log", indexes = @Index(name = "idx_audit_created", columnList = "created_at"))
@Getter
@Setter
public class AuditLog {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 160)
    private String actor;

    @Column(nullable = false, length = 40)
    private String action;

    @Column(length = 80)
    private String target;

    @Column(length = 300)
    private String detail;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt = Instant.now();

    @Column(length = 64)
    private String prevHash;

    @Column(length = 64)
    private String hash;
}
