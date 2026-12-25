package com.ankit.campusopd.service;

import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Set;

@Service
public class GoogleAuthService {
    private static final Logger log = LoggerFactory.getLogger(GoogleAuthService.class);
    private static final Set<String> ISSUERS = Set.of("accounts.google.com", "https://accounts.google.com");

    public record GoogleProfile(String email, String name) {}

    private final String clientId;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(6)).build();

    public GoogleAuthService(@Value("${app.google.client-id:}") String clientId) {
        this.clientId = clientId == null ? "" : clientId.trim();
    }

    public boolean isConfigured() {
        return !clientId.isEmpty();
    }

    public String clientId() {
        return clientId;
    }

    public GoogleProfile verify(String idToken) {
        if (!isConfigured()) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                    "Google sign-in isn't set up on this server yet.");
        }
        if (idToken == null || idToken.isBlank() || idToken.length() > 4096) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Missing Google credential.");
        }
        try {
            HttpRequest req = HttpRequest.newBuilder(URI.create(
                            "https://oauth2.googleapis.com/tokeninfo?id_token="
                                    + URLEncoder.encode(idToken, StandardCharsets.UTF_8)))
                    .timeout(Duration.ofSeconds(8)).GET().build();
            HttpResponse<String> res = http.send(req, HttpResponse.BodyHandlers.ofString());
            if (res.statusCode() != 200) {
                throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Google sign-in failed. Please try again.");
            }
            JsonObject o = JsonParser.parseString(res.body()).getAsJsonObject();
            String aud = str(o, "aud");
            String iss = str(o, "iss");
            String email = str(o, "email");
            boolean verified = "true".equalsIgnoreCase(str(o, "email_verified"));
            long exp = str(o, "exp").isEmpty() ? 0 : Long.parseLong(str(o, "exp"));

            if (!clientId.equals(aud) || !ISSUERS.contains(iss) || !verified || email.isEmpty()
                    || exp * 1000 < System.currentTimeMillis()) {
                throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Google sign-in failed. Please try again.");
            }
            String name = str(o, "name");
            return new GoogleProfile(email.toLowerCase(), name.isEmpty() ? email.substring(0, email.indexOf('@')) : name);
        } catch (ResponseStatusException e) {
            throw e;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Google sign-in was interrupted.");
        } catch (Exception e) {
            log.error("Google token verification failed: {}", e.toString());
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                    "Couldn't reach Google to verify your sign-in. Check your internet connection.");
        }
    }

    private static String str(JsonObject o, String key) {
        return o.has(key) && !o.get(key).isJsonNull() ? o.get(key).getAsString() : "";
    }
}
