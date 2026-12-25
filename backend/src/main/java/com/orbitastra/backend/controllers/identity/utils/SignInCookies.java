package com.orbitastra.backend.controllers.identity.utils;

import java.time.Duration;
import java.time.Instant;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import com.orbitastra.backend.common.current.IdTokenCookie;
import com.orbitastra.backend.controllers.identity.AuthController;
import com.orbitastra.backend.services.identity.SignedIn;
import jakarta.servlet.http.HttpServletRequest;

/**
 * Turns a sign-in into the response that sets its cookies. Two controllers set the same two
 * cookies the same way: sign-in (#4) and platform sign-in (#23), so it lives here rather than in
 * either of them.
 *
 * <p>Both cookies are HttpOnly so page scripts cannot read them, and SameSite=Lax so another site
 * cannot send them. The refresh token goes only to /auth, so the rest of the app never sees it.
 */
public final class SignInCookies {

    private SignInCookies() {
    }

    /**
     * The 200 response with the idtoken cookie, and the refreshtoken cookie when there is one.
     *
     * <p>Used by: AuthController (#2, #4, #7, #8, #10), PlatformAuthController (#23).
     */
    public static <T> ResponseEntity<T> withSignInCookies(SignedIn signedIn, HttpServletRequest httpRequest, T body) {

        // Secure only over HTTPS: a browser drops a Secure cookie on a plain http:// page, so in
        // development the cookies would never arrive.
        boolean secure = httpRequest.isSecure();
        Instant now = Instant.now();

        ResponseCookie idCookie = ResponseCookie.from(IdTokenCookie.COOKIE_NAME, signedIn.idToken())
                .path("/")
                .httpOnly(true)
                .secure(secure)
                .sameSite("Lax")
                .maxAge(Duration.between(now, signedIn.idTokenExpiresAt()))
                .build();

        if (signedIn.refreshToken() == null) {
            return ResponseEntity.ok()
                    .header(HttpHeaders.SET_COOKIE, idCookie.toString())
                    .body(body);
        }

        ResponseCookie refreshCookie = ResponseCookie.from(AuthController.REFRESH_COOKIE_NAME, signedIn.refreshToken())
                .path("/auth")
                .httpOnly(true)
                .secure(secure)
                .sameSite("Lax")
                .maxAge(Duration.between(now, signedIn.refreshTokenExpiresAt()))
                .build();

        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, idCookie.toString())
                .header(HttpHeaders.SET_COOKIE, refreshCookie.toString())
                .body(body);
    }
}
