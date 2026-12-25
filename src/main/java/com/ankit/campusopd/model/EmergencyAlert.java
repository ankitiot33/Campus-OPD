package com.ankit.campusopd.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import java.time.Instant;

@Entity
@Table(name = "emergency_alerts", indexes = {
        @Index(name = "idx_em_status_raised", columnList = "status,raised_at"),
        @Index(name = "idx_em_reporter", columnList = "reporter_id")})
@Getter
@Setter
public class EmergencyAlert {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Version
    private Long version;

    @Column(nullable = false, length = 16)
    private String code;

    @ManyToOne
    @JoinColumn(name = "reporter_id")
    private User reporter;

    @Column(nullable = false, length = 80)
    private String patientName;

    @Column(length = 24)
    private String phone;

    @Column(nullable = false, length = 120)
    private String location;

    @Column(nullable = false, length = 24)
    private String category;

    @Column(length = 300)
    private String description;

    private boolean forSomeoneElse;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private EmergencyStatus status = EmergencyStatus.RAISED;

    @Column(nullable = false, length = 40)
    private String trackKey;

    @Column(name = "raised_at", nullable = false)
    private Instant raisedAt = Instant.now();
    private Instant acknowledgedAt;
    private Instant onTheWayAt;
    private Instant arrivedAt;
    private Instant closedAt;

    @Column(length = 120)
    private String respondedBy;
}
