package com.ankit.campusopd.repository;

import com.ankit.campusopd.model.OtpChallenge;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Transactional;
import java.time.Instant;
import java.util.List;
import java.util.Optional;

public interface OtpRepository extends JpaRepository<OtpChallenge, Long> {

    Optional<OtpChallenge> findFirstByEmailAndPurposeAndConsumedFalseOrderByIdDesc(String email, String purpose);

    Optional<OtpChallenge> findFirstByEmailAndPurposeOrderByIdDesc(String email, String purpose);

    List<OtpChallenge> findByEmailAndPurposeAndConsumedFalse(String email, String purpose);

    long countByEmailAndPurposeAndCreatedAtAfter(String email, String purpose, Instant after);

    List<OtpChallenge> findByExpiresAtBefore(Instant cutoff);

    @Transactional
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("update OtpChallenge c set c.attempts = c.attempts + 1 where c.id = :id and c.consumed = false and c.attempts < :max")
    int countAttempt(@Param("id") Long id, @Param("max") int max);

    @Transactional
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("update OtpChallenge c set c.consumed = true where c.id = :id")
    int markConsumed(@Param("id") Long id);

    @Transactional
    @Modifying
    @Query("delete from OtpChallenge c where c.email = :email")
    int deleteAllForEmail(@Param("email") String email);
}
