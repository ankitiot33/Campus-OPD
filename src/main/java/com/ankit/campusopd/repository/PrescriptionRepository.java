package com.ankit.campusopd.repository;

import com.ankit.campusopd.model.Prescription;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface PrescriptionRepository extends JpaRepository<Prescription, Long> {
    @EntityGraph(attributePaths = {"token", "patient"})
    List<Prescription> findByPatientIdOrderByDateDesc(Long patientId);
}
