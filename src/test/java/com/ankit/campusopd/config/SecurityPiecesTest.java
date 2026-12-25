package com.ankit.campusopd.config;

import com.ankit.campusopd.model.Role;
import com.ankit.campusopd.model.User;
import io.jsonwebtoken.Claims;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;

class SecurityPiecesTest {

    private static User user() {
        User u = new User();
        u.setEmail("a@example.com");
        u.setRole(Role.STAFF);
        return u;
    }

    @Test
    void tokenRoundTripKeepsSubject() {
        JwtService jwt = new JwtService("0123456789-0123456789-0123456789", 60_000);
        Claims c = jwt.parse(jwt.generateToken(user()));
        assertEquals("a@example.com", c.getSubject());
        assertEquals(JwtService.ISSUER, c.getIssuer());
    }

    @Test
    void tokenFromAnotherKeyIsRejected() {
        JwtService a = new JwtService("0123456789-0123456789-0123456789", 60_000);
        JwtService b = new JwtService("ABCDEFGHIJ-ABCDEFGHIJ-ABCDEFGHIJ", 60_000);
        String token = a.generateToken(user());
        assertThrows(Exception.class, () -> b.parse(token));
    }

    @Test
    void tooShortSecretIsRefused() {
        assertThrows(IllegalStateException.class, () -> new JwtService("short", 60_000));
    }

    @Test
    void emptyOrPublicDefaultSecretNeverBecomesTheKey() {
        JwtService empty = new JwtService("", 60_000);
        JwtService old = new JwtService("change-this-to-a-long-random-secret-key-min-32-chars", 60_000);
        String token = old.generateToken(user());
        assertThrows(Exception.class, () -> empty.parse(token));
    }

    @Test
    void otpKeyIsDifferentFromTheSecret() {
        JwtService jwt = new JwtService("0123456789-0123456789-0123456789", 60_000);
        assertFalse(java.util.Arrays.equals(jwt.otpKey(), "0123456789-0123456789-0123456789".getBytes()));
    }

    @Test
    void authEndpointsAreRateLimited() throws Exception {
        RateLimitFilter filter = new RateLimitFilter(3, 2);
        int last = 0;
        for (int i = 0; i < 4; i++) {
            MockHttpServletRequest req = new MockHttpServletRequest("POST", "/api/auth/login");
            req.setRemoteAddr("10.0.0.5");
            MockHttpServletResponse res = new MockHttpServletResponse();
            filter.doFilter(req, res, new MockFilterChain());
            last = res.getStatus();
        }
        assertEquals(429, last);
    }

    @Test
    void otherAddressesAreNotAffected() throws Exception {
        RateLimitFilter filter = new RateLimitFilter(1, 1);
        for (String ip : new String[]{"10.0.0.1", "10.0.0.2"}) {
            MockHttpServletRequest req = new MockHttpServletRequest("POST", "/api/auth/login");
            req.setRemoteAddr(ip);
            MockHttpServletResponse res = new MockHttpServletResponse();
            filter.doFilter(req, res, new MockFilterChain());
            assertEquals(200, res.getStatus());
        }
    }
}
