package com.ankit.campusopd.service;

import com.ankit.campusopd.dto.Dtos.AuditVerifyResult;
import com.ankit.campusopd.model.AuditLog;
import com.ankit.campusopd.repository.AuditRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.HexFormat;
import java.util.List;

@Service
public class AuditService {
    private static final Logger log = LoggerFactory.getLogger(AuditService.class);
    private static final int PAGE = 500;
    private final AuditRepository repo;
    private final TransactionTemplate ownTransaction;

    public AuditService(AuditRepository repo, PlatformTransactionManager txManager) {
        this.repo = repo;
        this.ownTransaction = new TransactionTemplate(txManager);
        this.ownTransaction.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
    }

    public synchronized void record(String actor, String action, String target, String detail) {
        try {
            AuditLog a = new AuditLog();
            a.setActor(cut(actor == null ? "system" : actor, 160));
            a.setAction(cut(action, 40));
            a.setTarget(target == null ? null : cut(target, 80));
            a.setDetail(detail == null ? null : cut(detail, 300));
            a.setCreatedAt(Instant.now().truncatedTo(ChronoUnit.MILLIS));
            ownTransaction.executeWithoutResult(status -> {
                AuditLog last = repo.findTopByOrderByIdDesc();
                String prev = last == null || last.getHash() == null ? "" : last.getHash();
                a.setPrevHash(prev.isEmpty() ? null : prev);
                a.setHash(hashOf(prev, a));
                repo.save(a);
            });
        } catch (Exception e) {
            log.warn("Could not write audit entry {}: {}", action, e.toString());
        }
    }

    public AuditVerifyResult verify() {
        int checked = 0;
        long afterId = 0;
        String expectedPrev = null;
        while (true) {
            List<AuditLog> rows = repo.findByIdGreaterThanOrderByIdAsc(afterId, PageRequest.of(0, PAGE));
            if (rows.isEmpty()) break;
            for (AuditLog r : rows) {
                afterId = r.getId();
                if (r.getHash() == null) continue;
                String prev = r.getPrevHash() == null ? "" : r.getPrevHash();
                if (expectedPrev != null && !prev.equals(expectedPrev)) {
                    return new AuditVerifyResult(false, checked, r.getId(),
                            "A record before #" + r.getId() + " was removed or changed.");
                }
                if (!hashOf(prev, r).equals(r.getHash())) {
                    return new AuditVerifyResult(false, checked, r.getId(), "Record #" + r.getId() + " was modified.");
                }
                expectedPrev = r.getHash();
                checked++;
            }
        }
        return new AuditVerifyResult(true, checked, null,
                checked == 0 ? "No protected records yet." : "All " + checked + " records are intact.");
    }

    private static String hashOf(String prev, AuditLog a) {
        String data = String.join("|", prev, a.getActor(), a.getAction(),
                a.getTarget() == null ? "" : a.getTarget(),
                a.getDetail() == null ? "" : a.getDetail(),
                Long.toString(a.getCreatedAt().toEpochMilli()));
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(data.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception e) {
            throw new IllegalStateException("SHA-256 unavailable", e);
        }
    }

    private static String cut(String s, int max) {
        return s.length() <= max ? s : s.substring(0, max);
    }
}
