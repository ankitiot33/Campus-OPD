package com.ankit.campusopd.service;

import com.ankit.campusopd.dto.Dtos.TokenResponse;
import com.ankit.campusopd.model.QueueToken;
import com.ankit.campusopd.model.TokenStatus;
import com.ankit.campusopd.model.User;
import com.ankit.campusopd.repository.PrescriptionRepository;
import com.ankit.campusopd.repository.TokenRepository;
import com.ankit.campusopd.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import java.util.Optional;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class TokenServiceTest {

    private static final String EMAIL = "asha@example.com";

    private final TokenRepository tokens = mock(TokenRepository.class);
    private final UserRepository users = mock(UserRepository.class);
    private final TokenService service = new TokenService(tokens, users,
            mock(PrescriptionRepository.class), mock(OpdHours.class));
    private final User asha = patient(7L);

    @BeforeEach
    void signedInPatient() {
        when(users.findByEmail(EMAIL)).thenReturn(Optional.of(asha));
    }

    @Test
    void newTokenTakesTheNextNumberInThatDepartment() {
        when(tokens.findMaxSequence(eq("General Medicine"), any())).thenReturn(4);
        when(tokens.saveAndFlush(any())).thenAnswer(invocation -> invocation.getArgument(0));

        TokenResponse response = service.generate(EMAIL, "General Medicine");

        assertEquals("GM-005", response.tokenNumber());
        assertEquals("waiting", response.status());
    }

    @Test
    void numberClashInTheDatabaseIsRetried() {
        when(tokens.findMaxSequence(eq("Dental"), any())).thenReturn(4, 5);
        when(tokens.saveAndFlush(any()))
                .thenThrow(new DataIntegrityViolationException("duplicate sequence"))
                .thenAnswer(invocation -> invocation.getArgument(0));

        TokenResponse response = service.generate(EMAIL, "Dental");

        assertEquals("DN-006", response.tokenNumber());
    }

    @Test
    void patientCannotHoldTwoActiveTokens() {
        when(tokens.findFirstByPatientIdAndStatusIn(eq(7L), any())).thenReturn(Optional.of(new QueueToken()));

        ResponseStatusException error = assertThrows(ResponseStatusException.class,
                () -> service.generate(EMAIL, "ENT"));

        assertEquals(HttpStatus.CONFLICT, error.getStatusCode());
        verify(tokens, never()).saveAndFlush(any());
    }

    @Test
    void unknownDepartmentIsRejected() {
        ResponseStatusException error = assertThrows(ResponseStatusException.class,
                () -> service.generate(EMAIL, "Cardiology"));

        assertEquals(HttpStatus.BAD_REQUEST, error.getStatusCode());
    }

    @Test
    void anotherPatientsTokenCannotBeCancelled() {
        QueueToken other = token(patient(99L), TokenStatus.WAITING);
        when(tokens.findById(1L)).thenReturn(Optional.of(other));

        ResponseStatusException error = assertThrows(ResponseStatusException.class,
                () -> service.cancel(EMAIL, 1L));

        assertEquals(HttpStatus.NOT_FOUND, error.getStatusCode());
        assertEquals(TokenStatus.WAITING, other.getStatus());
    }

    @Test
    void tokenCannotBeCancelledOnceCalled() {
        when(tokens.findById(1L)).thenReturn(Optional.of(token(asha, TokenStatus.IN_PROGRESS)));

        ResponseStatusException error = assertThrows(ResponseStatusException.class,
                () -> service.cancel(EMAIL, 1L));

        assertEquals(HttpStatus.CONFLICT, error.getStatusCode());
    }

    private static User patient(Long id) {
        User user = new User();
        user.setId(id);
        user.setName("Asha");
        return user;
    }

    private static QueueToken token(User owner, TokenStatus status) {
        QueueToken token = new QueueToken();
        token.setPatient(owner);
        token.setStatus(status);
        return token;
    }
}
