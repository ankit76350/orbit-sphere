package com.orbitastra.backend.controllers.identity;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.orbitastra.backend.dto.identity.auth.request.SignUpRequest;
import com.orbitastra.backend.dto.identity.auth.response.SignUpResponse;
import com.orbitastra.backend.services.identity.AuthService;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;

/**
 * Sign up, sign in and sign out. The plan is in {@code controllers/identity/README.md}.
 *
 * <p>These are open to anybody, because nobody is signed in yet. There are no gates: the gates ask
 * about a school, and there is no school here.
 */
@RestController
@RequiredArgsConstructor
@RequestMapping("/auth")
public class AuthController {

    private final AuthService authService;

    /**
     * Endpoint #1 — a school owner makes their own login.
     *
     * <p>No Location header: there is no address to read an account by its id, only {@code /auth/me}.
     */
    @PostMapping("/sign-up")
    public ResponseEntity<SignUpResponse> signUp(@Valid @RequestBody SignUpRequest request) {
        SignUpResponse response = authService.signUp(request);
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }
}
