package com.ankit.campusopd.repository;

import com.ankit.campusopd.model.AuditLog;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Transactional;
import java.time.Instant;
import org.springframework.data.domain.Pageable;
import java.util.List;

public interface AuditRepository extends JpaRepository<AuditLog, Long> {
    List<AuditLog> findTop60ByOrderByIdDesc();

    AuditLog findTopByOrderByIdDesc();

    List<AuditLog> findByIdGreaterThanOrderByIdAsc(Long id, Pageable page);

    @Transactional
    @Modifying
    @Query("delete from AuditLog a where a.createdAt < :cutoff")
    int deleteOlderThan(@Param("cutoff") Instant cutoff);
}
