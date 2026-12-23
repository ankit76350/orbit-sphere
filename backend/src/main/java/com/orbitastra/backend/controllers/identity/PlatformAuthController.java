package com.orbitastra.backend.controllers.identity;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.orbitastra.backend.common.current.IdTokenCookie;
import com.orbitastra.backend.dto.identity.auth.response.PlatformMeResponse;
import com.orbitastra.backend.services.identity.AuthService;
import com.orbitastra.backend.services.identity.PlatformAuthService;

import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;

/**
 * The platform user's own endpoints. A platform user signs in with #4 like everybody else; there is
 * no second sign-in.
 */
@RestController
@RequestMapping("/platform/auth")
@RequiredArgsConstructor
public class PlatformAuthController {

    private final PlatformAuthService platformAuthService;
    private final IdTokenCookie idToken;

    /**
     * Endpoint #18 — am I a platform user? 200 with who they are; 401 NOT_SIGNED_IN; 403
     * NOT_PLATFORM_USER.
     */
    @GetMapping("/me")
    public ResponseEntity<PlatformMeResponse> me(HttpServletRequest httpRequest) {
        String accountDocsId = idToken.claim(httpRequest, AuthService.ACCOUNT_CLAIM);
        String sessionDocsId = idToken.claim(httpRequest, AuthService.SESSION_CLAIM);
        return ResponseEntity.ok(platformAuthService.me(accountDocsId, sessionDocsId));
    }
}
