package com.ankit.campusopd.repository;

import com.ankit.campusopd.model.QueueToken;
import com.ankit.campusopd.model.TokenStatus;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Transactional;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface TokenRepository extends JpaRepository<QueueToken, Long> {

    @EntityGraph(attributePaths = "patient")
    List<QueueToken> findByStatusOrderByIdAsc(TokenStatus status);

    @EntityGraph(attributePaths = "patient")
    List<QueueToken> findByStatusAndDepartmentOrderByIdAsc(TokenStatus status, String department);

    @EntityGraph(attributePaths = "patient")
    List<QueueToken> findTop3ByStatusAndDepartmentOrderByIdAsc(TokenStatus status, String department);

    @EntityGraph(attributePaths = "patient")
    List<QueueToken> findTop50ByStatusOrderByCompletedAtDesc(TokenStatus status);

    @EntityGraph(attributePaths = "patient")
    List<QueueToken> findTop50ByStatusAndDepartmentOrderByCompletedAtDesc(TokenStatus status, String department);

    @EntityGraph(attributePaths = "patient")
    List<QueueToken> findTop20ByDepartmentAndStatusOrderByCompletedAtDesc(String department, TokenStatus status);

    Optional<QueueToken> findFirstByPatientIdAndStatusIn(Long patientId, Collection<TokenStatus> statuses);

    Optional<QueueToken> findFirstByDepartmentAndTokenDateAndCalledAtNotNullOrderByCalledAtDesc(String department, LocalDate date);

    @EntityGraph(attributePaths = "patient")
    List<QueueToken> findByTokenDate(LocalDate date);

    List<QueueToken> findByPatientIdOrderByIdDesc(Long patientId);

    long countByStatus(TokenStatus status);

    long countByDepartmentAndStatus(String department, TokenStatus status);

    long countByDepartmentAndStatusAndIdLessThan(String department, TokenStatus status, Long id);

    long countByStatusAndCompletedAtAfter(TokenStatus status, Instant after);

    long countByStatusAndDepartmentAndCompletedAtAfter(TokenStatus status, String department, Instant after);

    @Query("select coalesce(max(t.sequenceNo), 0) from QueueToken t where t.department = :dept and t.tokenDate = :date")
    Integer findMaxSequence(@Param("dept") String dept, @Param("date") LocalDate date);

    @Query("select t.department, count(t) from QueueToken t where t.status = :status group by t.department")
    List<Object[]> countByDepartmentForStatus(@Param("status") TokenStatus status);

    @Query("select t.tokenDate, count(t) from QueueToken t where t.tokenDate >= :from group by t.tokenDate order by t.tokenDate")
    List<Object[]> countPerDaySince(@Param("from") LocalDate from);

    @Query("select t.tokenDate, t.department, t.status, count(t) from QueueToken t where t.tokenDate >= :from "
            + "group by t.tokenDate, t.department, t.status order by t.tokenDate")
    List<Object[]> reportRows(@Param("from") LocalDate from);

    @Transactional
    @Modifying
    @Query("update QueueToken t set t.status = :to, t.activeKey = null where t.status in (:from) and t.tokenDate < :date")
    int expireOlderThan(@Param("from") Collection<TokenStatus> from,
                        @Param("to") TokenStatus to,
                        @Param("date") LocalDate date);
}
