package com.ankit.campusopd.controller;

import com.ankit.campusopd.dto.Dtos.AuditVerifyResult;
import com.ankit.campusopd.dto.Dtos.AuditView;
import com.ankit.campusopd.service.AuditService;
import com.ankit.campusopd.repository.AuditRepository;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import java.util.List;

@RestController
@RequestMapping("/api/staff")
public class StaffController {
    private final AuditRepository audit;
    private final AuditService auditService;

    public StaffController(AuditRepository audit, AuditService auditService) {
        this.audit = audit;
        this.auditService = auditService;
    }

    @GetMapping("/audit/verify")
    @PreAuthorize("hasRole('STAFF')")
    public AuditVerifyResult verifyAudit() {
        return auditService.verify();
    }

    @GetMapping("/audit")
    @PreAuthorize("hasRole('STAFF')")
    public List<AuditView> audit() {
        return audit.findTop60ByOrderByIdDesc().stream()
                .map(a -> new AuditView(a.getId(), a.getActor(), a.getAction(), a.getTarget(), a.getDetail(), a.getCreatedAt()))
                .toList();
    }
}
