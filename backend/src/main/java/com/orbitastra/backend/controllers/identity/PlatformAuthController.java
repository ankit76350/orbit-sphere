package com.orbitastra.backend.controllers.identity;

import java.util.List;

import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.orbitastra.backend.common.current.IdTokenCookie;
import com.orbitastra.backend.controllers.identity.utils.SignInCookies;
import com.orbitastra.backend.dto.identity.platform.request.AddPlatformUserRequest;
import com.orbitastra.backend.dto.identity.platform.request.PlatformSignInRequest;
import com.orbitastra.backend.dto.identity.platform.request.ReinvitePlatformUserRequest;
import com.orbitastra.backend.dto.identity.platform.response.AddPlatformUserResponse;
import com.orbitastra.backend.dto.identity.platform.response.PlatformMeResponse;
import com.orbitastra.backend.dto.identity.platform.response.PlatformUserResponse;
import com.orbitastra.backend.services.identity.AuthService;
import com.orbitastra.backend.services.identity.PlatformSignedIn;
import com.orbitastra.backend.services.identity.PlatformAuthService;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;

/**
 * The platform user endpoints. A platform user signs in with #23: the same login and password as
 * #4, plus the platform access key. #4 still works for them too; #23 is the extra gate the web app
 * uses before showing the platform pages.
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
     * Endpoint #23 — sign in to the platform with the access key, a login and a password. Sets the
     * same two cookies as #4. 200 with who they are; 403 PLATFORM_KEY_INVALID; then everything #4
     * can answer; 403 NOT_PLATFORM_USER.
     */
    @PostMapping("/auth/sign-in")
    public ResponseEntity<PlatformMeResponse> signIn(@Valid @RequestBody PlatformSignInRequest request,
            HttpServletRequest httpRequest) {
        PlatformSignedIn signedIn = platformAuthService.signIn(request,
                httpRequest.getHeader(HttpHeaders.USER_AGENT), httpRequest.getRemoteAddr());
        return SignInCookies.withSignInCookies(signedIn.tokens(), httpRequest, signedIn.me());
    }

    /**
     * Endpoint #19 — make a new account that is a platform user; its password and a code are emailed.
     * 201 with the account; 400 bad field or PASSWORD_TOO_WEAK; 409 ACCOUNT_ALREADY_EXISTS. The guard
     * answers 401 NOT_SIGNED_IN and 403 NOT_PLATFORM_USER first.
     */
    @PostMapping("/users")
    public ResponseEntity<AddPlatformUserResponse> addPlatformUser(@Valid @RequestBody AddPlatformUserRequest request,
            HttpServletRequest httpRequest) {
        String addedByDocsId = idToken.claim(httpRequest, AuthService.ACCOUNT_CLAIM);
        return ResponseEntity.status(HttpStatus.CREATED).body(platformAuthService.addPlatformUser(addedByDocsId, request));
    }

    /**
     * Endpoint #22 — send the invite again with a new password, for a platform user who never verified.
     * 200 with the account; 400 PASSWORD_TOO_WEAK; 404 PLATFORM_USER_NOT_FOUND; 409 ALREADY_VERIFIED;
     * 429 CODE_REQUESTED_TOO_OFTEN. The guard answers 401 and 403 first.
     */
    @PostMapping("/users/{userAccountDocsId}/reinvite")
    public ResponseEntity<AddPlatformUserResponse> reinvitePlatformUser(@PathVariable String userAccountDocsId,
            @Valid @RequestBody ReinvitePlatformUserRequest request) {
        return ResponseEntity.ok(platformAuthService.reinvitePlatformUser(userAccountDocsId, request));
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
