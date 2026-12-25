package com.ankit.campusopd.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import java.time.Instant;

@Entity
@Table(name = "prescriptions",
        indexes = @Index(name = "idx_rx_patient_date", columnList = "patient_id,visit_date"))
@Getter
@Setter
public class Prescription {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(optional = false)
    @JoinColumn(name = "token_id")
    private QueueToken token;

    @ManyToOne(optional = false)
    @JoinColumn(name = "patient_id")
    private User patient;

    @Column(nullable = false)
    private String doctorName;

    @Column(nullable = false)
    private String department;

    @Column(nullable = false, length = 500)
    private String diagnosis;

    @Column(nullable = false, length = 1000)
    private String medicines;

    @Column(nullable = false, length = 500)
    private String dosageInstructions;

    @Column(length = 500)
    private String remarks;

    @Column(name = "visit_date")
    private Instant date = Instant.now();
}
