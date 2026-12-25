package com.ankit.campusopd.controller;

import com.ankit.campusopd.dto.Dtos.TwoFactorCode;
import com.ankit.campusopd.dto.Dtos.TwoFactorEnabled;
import com.ankit.campusopd.dto.Dtos.TwoFactorSetup;
import com.ankit.campusopd.dto.Dtos.TwoFactorStatus;
import com.ankit.campusopd.service.TwoFactorService;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import java.util.Map;

@RestController
@RequestMapping("/api/staff/2fa")
public class TwoFactorController {
    private final TwoFactorService twoFactor;

    public TwoFactorController(TwoFactorService twoFactor) {
        this.twoFactor = twoFactor;
    }

    @GetMapping("/status")
    @PreAuthorize("hasRole('STAFF')")
    public TwoFactorStatus status(Authentication auth) {
        return twoFactor.status(auth.getName());
    }

    @PostMapping("/setup")
    @PreAuthorize("hasRole('STAFF')")
    public TwoFactorSetup setup(Authentication auth) {
        return twoFactor.setup(auth.getName());
    }

    @PostMapping("/enable")
    @PreAuthorize("hasRole('STAFF')")
    public TwoFactorEnabled enable(@RequestBody TwoFactorCode req, Authentication auth) {
        return new TwoFactorEnabled(twoFactor.enable(auth.getName(), req.code()));
    }

    @PostMapping("/disable")
    @PreAuthorize("hasRole('STAFF')")
    public Map<String, String> disable(@RequestBody TwoFactorCode req, Authentication auth) {
        twoFactor.disable(auth.getName(), req.code());
        return Map.of("message", "2-step verification is off.");
    }
}
