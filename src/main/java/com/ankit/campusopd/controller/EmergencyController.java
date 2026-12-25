package com.ankit.campusopd.controller;

import com.ankit.campusopd.dto.Dtos.*;
import com.ankit.campusopd.service.AuditService;
import com.ankit.campusopd.service.EmergencyService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/emergency")
public class EmergencyController {
    private final EmergencyService emergency;
    private final AuditService audit;

    public EmergencyController(EmergencyService emergency, AuditService audit) {
        this.emergency = emergency;
        this.audit = audit;
    }

    @PostMapping
    public EmergencyCreated raise(@RequestBody EmergencyRequest req, Authentication auth, HttpServletRequest http) {
        String email = (auth instanceof UsernamePasswordAuthenticationToken) ? auth.getName() : null;
        EmergencyCreated created = emergency.raise(req, email, http.getRemoteAddr());
        EmergencyView v = created.alert();
        if ("raised".equals(v.status())) {
            audit.record(email == null ? "anonymous" : email, "EMERGENCY_RAISED", v.code(), v.category() + " at " + v.location());
        }
        return created;
    }

    @GetMapping("/track/{id}")
    public EmergencyView track(@PathVariable Long id,
                               @RequestParam(required = false) String key,
                               @RequestHeader(value = "X-Track-Key", required = false) String headerKey) {
        return emergency.track(id, headerKey != null ? headerKey : key);
    }

    @PostMapping("/track/{id}/cancel")
    public EmergencyView cancel(@PathVariable Long id,
                                @RequestParam(required = false) String key,
                                @RequestHeader(value = "X-Track-Key", required = false) String headerKey) {
        return emergency.cancel(id, headerKey != null ? headerKey : key);
    }

    @GetMapping("/my-active")
    @PreAuthorize("hasRole('PATIENT')")
    public ResponseEntity<EmergencyCreated> myActive(Authentication auth) {
        EmergencyCreated c = emergency.myActive(auth.getName());
        return c == null ? ResponseEntity.noContent().build() : ResponseEntity.ok(c);
    }

    @GetMapping("/active")
    @PreAuthorize("hasRole('STAFF')")
    public EmergencyList active() {
        return emergency.list();
    }

    @PostMapping("/{id}/status")
    @PreAuthorize("hasRole('STAFF')")
    public EmergencyView status(@PathVariable Long id, @RequestBody EmergencyStatusRequest req, Authentication auth) {
        EmergencyView v = emergency.updateStatus(id, req.status(), auth.getName());
        audit.record(auth.getName(), "EMERGENCY_" + v.status().toUpperCase().replace('-', '_'), v.code(), v.location());
        return v;
    }
}
