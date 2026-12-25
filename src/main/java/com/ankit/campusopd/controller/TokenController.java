package com.ankit.campusopd.controller;

import com.ankit.campusopd.dto.Dtos.*;
import com.ankit.campusopd.service.AuditService;
import com.ankit.campusopd.service.StatsService;
import com.ankit.campusopd.service.TokenService;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/tokens")
public class TokenController {
    private final TokenService tokenService;
    private final StatsService statsService;
    private final AuditService audit;

    public TokenController(TokenService tokenService, StatsService statsService, AuditService audit) {
        this.tokenService = tokenService;
        this.statsService = statsService;
        this.audit = audit;
    }

    @PostMapping
    @PreAuthorize("hasRole('PATIENT')")
    public TokenResponse create(@RequestBody TokenRequest req, Authentication auth) {
        return tokenService.generate(auth.getName(), req.department());
    }

    @GetMapping("/my-active")
    @PreAuthorize("hasRole('PATIENT')")
    public ResponseEntity<TokenResponse> myActive(Authentication auth) {
        TokenResponse t = tokenService.myActive(auth.getName());
        return t == null
                ? ResponseEntity.noContent().cacheControl(CacheControl.noStore()).build()
                : ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(t);
    }

    @PostMapping("/{id}/cancel")
    @PreAuthorize("hasRole('PATIENT')")
    public TokenResponse cancel(@PathVariable Long id, Authentication auth) {
        return tokenService.cancel(auth.getName(), id);
    }

    @GetMapping("/department-count")
    public DeptCountResponse deptCount(@RequestParam String department) {
        return tokenService.deptCount(department);
    }

    @GetMapping("/queue")
    @PreAuthorize("hasRole('STAFF')")
    public ResponseEntity<QueueResponse> queue(@RequestParam(required = false) String department) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(tokenService.queue(department));
    }

    @GetMapping("/insights")
    @PreAuthorize("hasRole('STAFF')")
    public InsightsResponse insights() {
        return statsService.insights();
    }

    @GetMapping("/report.csv")
    @PreAuthorize("hasRole('STAFF')")
    public ResponseEntity<String> report(@RequestParam(defaultValue = "7") int days, Authentication auth) {
        audit.record(auth.getName(), "REPORT_DOWNLOAD", null, "CSV report, last " + Math.max(1, Math.min(days, 90)) + " days");
        return ResponseEntity.ok()
                .header("Content-Type", "text/csv; charset=UTF-8")
                .header("Content-Disposition", "attachment; filename=\"opd-report.csv\"")
                .body(statsService.reportCsv(days));
    }

    @PostMapping("/{id}/call")
    @PreAuthorize("hasRole('STAFF')")
    public TokenResponse call(@PathVariable Long id, Authentication auth) {
        TokenResponse t = tokenService.call(id);
        audit.record(auth.getName(), "CALL", t.tokenNumber(), "Called to " + t.department());
        return t;
    }

    @PostMapping("/{id}/skip")
    @PreAuthorize("hasRole('STAFF')")
    public TokenResponse skip(@PathVariable Long id, Authentication auth) {
        TokenResponse t = tokenService.skip(id);
        audit.record(auth.getName(), "NO_SHOW", t.tokenNumber(), "Marked as no-show");
        return t;
    }

    @PostMapping("/{id}/complete")
    @PreAuthorize("hasRole('STAFF')")
    public TokenResponse complete(@PathVariable Long id, @RequestBody CompleteRequest req, Authentication auth) {
        TokenResponse t = tokenService.complete(id, req, auth.getName());
        audit.record(auth.getName(), "COMPLETE", t.tokenNumber(), "Prescription saved");
        return t;
    }
}
