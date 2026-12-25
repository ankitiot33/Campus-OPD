package com.ankit.campusopd.controller;

import com.ankit.campusopd.dto.Dtos.PrescriptionResponse;
import com.ankit.campusopd.model.QueueToken;
import com.ankit.campusopd.model.TokenStatus;
import com.ankit.campusopd.service.AuditService;
import com.ankit.campusopd.model.User;
import com.ankit.campusopd.repository.PrescriptionRepository;
import com.ankit.campusopd.repository.TokenRepository;
import com.ankit.campusopd.repository.UserRepository;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;
import java.util.List;

@RestController
@RequestMapping("/api/prescriptions")
public class PrescriptionController {
    private final PrescriptionRepository prescriptionRepository;
    private final UserRepository userRepository;
    private final TokenRepository tokenRepository;
    private final AuditService audit;

    public PrescriptionController(PrescriptionRepository prescriptionRepository, UserRepository userRepository,
                                  TokenRepository tokenRepository, AuditService audit) {
        this.prescriptionRepository = prescriptionRepository;
        this.userRepository = userRepository;
        this.tokenRepository = tokenRepository;
        this.audit = audit;
    }

    @GetMapping("/my")
    @PreAuthorize("hasRole('PATIENT')")
    public List<PrescriptionResponse> my(Authentication auth) {
        User u = userRepository.findByEmail(auth.getName())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Please sign in again."));
        return prescriptionRepository.findByPatientIdOrderByDateDesc(u.getId())
                .stream().map(PrescriptionResponse::of).toList();
    }

    @GetMapping("/for-token/{tokenId}")
    @PreAuthorize("hasRole('STAFF')")
    public List<PrescriptionResponse> forToken(@PathVariable Long tokenId, Authentication auth) {
        QueueToken t = tokenRepository.findById(tokenId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Token not found."));
        if (t.getStatus() != TokenStatus.IN_PROGRESS) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "History is only available while the patient is in consultation.");
        }
        audit.record(auth.getName(), "VIEW_HISTORY", t.getTokenNumber(), "Opened earlier visits");
        return prescriptionRepository.findByPatientIdOrderByDateDesc(t.getPatient().getId())
                .stream().limit(5).map(PrescriptionResponse::of).toList();
    }
}
