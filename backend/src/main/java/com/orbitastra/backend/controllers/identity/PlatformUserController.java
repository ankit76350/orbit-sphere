package com.orbitastra.backend.controllers.identity;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.orbitastra.backend.common.current.IdTokenCookie;
import com.orbitastra.backend.dto.identity.platformuser.request.AddPlatformUserRequest;
import com.orbitastra.backend.dto.identity.platformuser.response.PlatformUserResponse;
import com.orbitastra.backend.services.identity.AuthService;
import com.orbitastra.backend.services.identity.PlatformAuthService;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;

/**
 * Who the platform users are. Everything here is behind the platform guard, so only a signed-in
 * platform user reaches it.
 */
@RestController
@RequestMapping("/platform/users")
@RequiredArgsConstructor
public class PlatformUserController {

    private final PlatformAuthService platformAuthService;
    private final IdTokenCookie idToken;

    /**
     * Endpoint #19 — make an existing ACTIVE account a platform user. 200 with the account; 400 bad
     * email; 404 ACCOUNT_NOT_FOUND; 409 ACCOUNT_NOT_ACTIVE or ALREADY_PLATFORM_USER. The guard
     * answers 401 NOT_SIGNED_IN and 403 NOT_PLATFORM_USER first.
     */
    @PostMapping
    public ResponseEntity<PlatformUserResponse> addPlatformUser(@Valid @RequestBody AddPlatformUserRequest request,
            HttpServletRequest httpRequest) {
        String addedByDocsId = idToken.claim(httpRequest, AuthService.ACCOUNT_CLAIM);
        return ResponseEntity.ok(platformAuthService.addPlatformUser(addedByDocsId, request));
    }
}
