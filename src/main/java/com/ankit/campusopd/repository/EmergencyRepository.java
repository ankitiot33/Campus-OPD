package com.ankit.campusopd.repository;

import com.ankit.campusopd.model.EmergencyAlert;
import com.ankit.campusopd.model.EmergencyStatus;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Transactional;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface EmergencyRepository extends JpaRepository<EmergencyAlert, Long> {

    @EntityGraph(attributePaths = "reporter")
    List<EmergencyAlert> findByStatusInOrderByRaisedAtAsc(Collection<EmergencyStatus> statuses);

    @EntityGraph(attributePaths = "reporter")
    List<EmergencyAlert> findTop10ByStatusInOrderByClosedAtDesc(Collection<EmergencyStatus> statuses);

    Optional<EmergencyAlert> findFirstByReporterIdAndStatusIn(Long reporterId, Collection<EmergencyStatus> statuses);

    long countByRaisedAtAfter(Instant after);

    List<EmergencyAlert> findByReporterId(Long reporterId);

    @Transactional
    @Modifying
    @Query("update EmergencyAlert a set a.patientName = 'Anonymised', a.phone = null, a.description = null, a.reporter = null "
            + "where a.status in :closed and a.closedAt < :cutoff and a.patientName <> 'Anonymised'")
    int anonymiseClosedBefore(@Param("closed") Collection<EmergencyStatus> closed, @Param("cutoff") Instant cutoff);

    @Transactional
    @Modifying
    @Query("update EmergencyAlert a set a.patientName = 'Anonymised', a.phone = null, a.description = null, a.reporter = null "
            + "where a.reporter.id = :userId")
    int scrubReporter(@Param("userId") Long userId);
}
