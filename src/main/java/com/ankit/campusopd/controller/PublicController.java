package com.ankit.campusopd.controller;

import com.ankit.campusopd.dto.Dtos.PublicStats;
import com.ankit.campusopd.service.TokenService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/public")
public class PublicController {
    private final TokenService tokenService;

    public PublicController(TokenService tokenService) {
        this.tokenService = tokenService;
    }

    @GetMapping("/stats")
    public PublicStats stats() {
        return tokenService.publicStats();
    }
}
