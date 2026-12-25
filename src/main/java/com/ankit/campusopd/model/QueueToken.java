package com.ankit.campusopd.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import java.time.Instant;
import java.time.LocalDate;

@Entity
@Table(name = "tokens",
        uniqueConstraints = {
                @UniqueConstraint(name = "uk_tokens_seq", columnNames = {"department", "token_date", "sequence_no"}),
                @UniqueConstraint(name = "uk_tokens_active_patient", columnNames = {"active_key"})
        },
        indexes = {
                @Index(name = "idx_tokens_status_dept", columnList = "status,department,id"),
                @Index(name = "idx_tokens_date_dept", columnList = "token_date,department"),
                @Index(name = "idx_tokens_status_completed", columnList = "status,completed_at"),
                @Index(name = "idx_tokens_patient", columnList = "patient_id")
        })
@Getter
@Setter
public class QueueToken {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Version
    private Long version;

    @Column(nullable = false)
    private String tokenNumber;

    @ManyToOne(optional = false)
    @JoinColumn(name = "patient_id")
    private User patient;

    @Column(nullable = false)
    private String department;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private TokenStatus status = TokenStatus.WAITING;

    @Column(name = "token_date", nullable = false)
    private LocalDate tokenDate;

    @Column(name = "sequence_no", nullable = false)
    private int sequenceNo;

    @Column(name = "active_key")
    private Long activeKey;

    private Instant issuedAt = Instant.now();
    private Instant calledAt;
    @Column(name = "completed_at")
    private Instant completedAt;
}
