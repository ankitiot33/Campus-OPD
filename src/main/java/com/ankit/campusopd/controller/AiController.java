package com.ankit.campusopd.controller;

import com.ankit.campusopd.dto.Dtos.AiTriageRequest;
import com.ankit.campusopd.dto.Dtos.AiTriageResponse;
import com.ankit.campusopd.service.TriageService;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/ai")
public class AiController {
    private final TriageService triage;

    public AiController(TriageService triage) {
        this.triage = triage;
    }

    @PostMapping("/triage")
    @PreAuthorize("hasRole('PATIENT')")
    public AiTriageResponse triage(@RequestBody AiTriageRequest req, Authentication auth) {
        return triage.triage(auth.getName(), req.symptoms());
    }
}
