package com.orbitastra.backend.controllers.identity;

import java.util.List;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.orbitastra.backend.common.current.IdTokenCookie;
import com.orbitastra.backend.dto.identity.platform.request.AddPlatformUserRequest;
import com.orbitastra.backend.dto.identity.platform.response.PlatformMeResponse;
import com.orbitastra.backend.dto.identity.platform.response.PlatformUserResponse;
import com.orbitastra.backend.services.identity.AuthService;
import com.orbitastra.backend.services.identity.PlatformAuthService;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;

/**
 * The platform user endpoints. A platform user signs in with #4 like everybody else; there is no
 * second sign-in.
 *
 * <p>/platform/auth/** checks the caller itself. Everything else under /platform/** is checked by the
 * platform guard first.
 */
@RestController
@RequestMapping("/platform")
@RequiredArgsConstructor
public class PlatformAuthController {

    private final PlatformAuthService platformAuthService;
    private final IdTokenCookie idToken;

    /**
     * Endpoint #18 — am I a platform user? 200 with who they are; 401 NOT_SIGNED_IN; 403
     * NOT_PLATFORM_USER.
     */
    @GetMapping("/auth/me")
    public ResponseEntity<PlatformMeResponse> me(HttpServletRequest httpRequest) {
        String accountDocsId = idToken.claim(httpRequest, AuthService.ACCOUNT_CLAIM);
        String sessionDocsId = idToken.claim(httpRequest, AuthService.SESSION_CLAIM);
        return ResponseEntity.ok(platformAuthService.me(accountDocsId, sessionDocsId));
    }

    /**
     * Endpoint #19 — make an existing ACTIVE account a platform user. 200 with the account; 400 bad
     * email; 404 ACCOUNT_NOT_FOUND; 409 ACCOUNT_NOT_ACTIVE or ALREADY_PLATFORM_USER. The guard
     * answers 401 NOT_SIGNED_IN and 403 NOT_PLATFORM_USER first.
     */
    @PostMapping("/users")
    public ResponseEntity<PlatformUserResponse> addPlatformUser(@Valid @RequestBody AddPlatformUserRequest request,
            HttpServletRequest httpRequest) {
        String addedByDocsId = idToken.claim(httpRequest, AuthService.ACCOUNT_CLAIM);
        return ResponseEntity.ok(platformAuthService.addPlatformUser(addedByDocsId, request));
    }

    /**
     * Endpoint #20 — every platform user, the oldest first. 200 with the list. The guard answers 401
     * NOT_SIGNED_IN and 403 NOT_PLATFORM_USER first.
     */
    @GetMapping("/users")
    public ResponseEntity<List<PlatformUserResponse>> listPlatformUsers() {
        return ResponseEntity.ok(platformAuthService.listPlatformUsers());
    }

    /**
     * Endpoint #21 — stop an account being a platform user; the account stays. 204; 404
     * PLATFORM_USER_NOT_FOUND; 409 LAST_PLATFORM_USER. The guard answers 401 and 403 first.
     */
    @DeleteMapping("/users/{userAccountDocsId}")
    public ResponseEntity<Void> removePlatformUser(@PathVariable String userAccountDocsId,
            HttpServletRequest httpRequest) {
        String removedByDocsId = idToken.claim(httpRequest, AuthService.ACCOUNT_CLAIM);
        platformAuthService.removePlatformUser(removedByDocsId, userAccountDocsId);
        return ResponseEntity.noContent().build();
    }
}
