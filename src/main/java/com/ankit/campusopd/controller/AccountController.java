package com.ankit.campusopd.controller;

import com.ankit.campusopd.dto.Dtos.DeleteAccountRequest;
import com.ankit.campusopd.service.AccountService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import java.util.Map;

@RestController
@RequestMapping("/api/account")
public class AccountController {
    private final AccountService account;

    public AccountController(AccountService account) {
        this.account = account;
    }

    @GetMapping("/export")
    public ResponseEntity<Map<String, Object>> export(Authentication auth) {
        return ResponseEntity.ok()
                .header("Content-Disposition", "attachment; filename=\"my-campus-opd-data.json\"")
                .body(account.export(auth.getName()));
    }

    @PostMapping("/delete")
    public Map<String, String> delete(@RequestBody DeleteAccountRequest req, Authentication auth) {
        account.deleteAccount(auth.getName(), req);
        return Map.of("message", "Your account was deleted.");
    }
}
