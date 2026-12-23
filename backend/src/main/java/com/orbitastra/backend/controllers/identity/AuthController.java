package com.orbitastra.backend.controllers.identity;

import java.time.Duration;
import java.time.Instant;

import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.CookieValue;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.orbitastra.backend.common.current.IdTokenCookie;
import com.orbitastra.backend.dto.identity.auth.request.ChangePasswordRequest;
import com.orbitastra.backend.dto.identity.auth.request.ForgotPasswordRequest;
import com.orbitastra.backend.dto.identity.auth.request.ResendCodeRequest;
import com.orbitastra.backend.dto.identity.auth.request.ResetPasswordRequest;
import com.orbitastra.backend.dto.identity.auth.request.SchoolSetupRequest;
import com.orbitastra.backend.dto.identity.auth.request.SignInRequest;
import com.orbitastra.backend.dto.identity.auth.request.SignUpRequest;
import com.orbitastra.backend.dto.identity.auth.request.VerifyEmailRequest;
import com.orbitastra.backend.dto.identity.auth.response.MeResponse;
import com.orbitastra.backend.dto.identity.auth.response.RefreshResponse;
import com.orbitastra.backend.dto.identity.auth.response.ResendCodeResponse;
import com.orbitastra.backend.dto.identity.auth.response.SignUpResponse;
import com.orbitastra.backend.services.identity.AuthService;
import com.orbitastra.backend.services.identity.SignedIn;

import jakarta.servlet.http.HttpServletRequest;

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

    /** The cookie that keeps a person signed in. Sent only to /auth, the one place that reads it. */
    public static final String REFRESH_COOKIE_NAME = "refreshtoken";

    private final AuthService authService;
    private final IdTokenCookie idToken;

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

    /**
     * Endpoint #2 — the emailed code and the password. The account becomes ACTIVE and the person
     * is signed in: the two cookies are set here.
     */
    @PostMapping("/verify-email")
    public ResponseEntity<MeResponse> verifyEmail(@Valid @RequestBody VerifyEmailRequest request, HttpServletRequest httpRequest) {
        SignedIn signedIn = authService.verifyEmail(request, httpRequest.getHeader(HttpHeaders.USER_AGENT), httpRequest.getRemoteAddr());
        return withSignInCookies(signedIn, httpRequest, signedIn.me());
    }

    /**
     * Endpoint #6 — sign out on this device. No body. Always 204, and both cookies are cleared, even
     * when there was nothing to end.
     */
    @PostMapping("/sign-out")
    public ResponseEntity<Void> signOut(
            @CookieValue(name = REFRESH_COOKIE_NAME, required = false) String refreshToken,
            HttpServletRequest httpRequest) {
        authService.signOut(refreshToken);

        // A cookie is cleared by sending it again, empty, with the same path and Max-Age 0.
        boolean secure = httpRequest.isSecure();
        ResponseCookie idCookie = ResponseCookie.from(IdTokenCookie.COOKIE_NAME, "")
                .path("/")
                .httpOnly(true)
                .secure(secure)
                .sameSite("Lax")
                .maxAge(0)
                .build();

        ResponseCookie refreshCookie = ResponseCookie.from(REFRESH_COOKIE_NAME, "")
                .path("/auth")
                .httpOnly(true)
                .secure(secure)
                .sameSite("Lax")
                .maxAge(0)
                .build();

        return ResponseEntity.noContent()
                .header(HttpHeaders.SET_COOKIE, idCookie.toString())
                .header(HttpHeaders.SET_COOKIE, refreshCookie.toString())
                .build();
    }

    /**
     * Endpoint #5 — who is signed in, and every school they belong to. No body: the account and the
     * session come from the idtoken cookie.
     */
    @GetMapping("/me")
    public ResponseEntity<MeResponse> me(HttpServletRequest httpRequest) {
        String accountDocsId = idToken.claim(httpRequest, AuthService.ACCOUNT_CLAIM);
        String sessionDocsId = idToken.claim(httpRequest, AuthService.SESSION_CLAIM);
        return ResponseEntity.ok(authService.me(accountDocsId, sessionDocsId));
    }

    /**
     * Endpoint #3 — a new 6-digit code. 200 says whether one was sent; 429 says how long to wait.
     */
    @PostMapping("/resend-code")
    public ResponseEntity<ResendCodeResponse> resendCode(@Valid @RequestBody ResendCodeRequest request) {
        return ResponseEntity.ok(authService.resendCode(request));
    }

    /**
     * Endpoint #9 — forgot password. 200 says whether a code was sent; 429 says how long to wait.
     */
    @PostMapping("/forgot-password")
    public ResponseEntity<ResendCodeResponse> forgotPassword(@Valid @RequestBody ForgotPasswordRequest request) {
        return ResponseEntity.ok(authService.forgotPassword(request));
    }

    /**
     * Endpoint #10 — choose a new password with the reset code. Signs out every device, then sets
     * both cookies for this one.
     */
    @PostMapping("/reset-password")
    public ResponseEntity<MeResponse> resetPassword(@Valid @RequestBody ResetPasswordRequest request, HttpServletRequest httpRequest) {
        SignedIn signedIn = authService.resetPassword(request, httpRequest.getHeader(HttpHeaders.USER_AGENT), httpRequest.getRemoteAddr());
        return withSignInCookies(signedIn, httpRequest, signedIn.me());
    }

    /**
     * Endpoint #11 — change the password while signed in. 204; this device stays signed in with its
     * cookies as they are, and every other device is signed out.
     */
    @PostMapping("/change-password")
    public ResponseEntity<Void> changePassword(@Valid @RequestBody ChangePasswordRequest request, HttpServletRequest httpRequest) {
        String accountDocsId = idToken.claim(httpRequest, AuthService.ACCOUNT_CLAIM);
        String sessionDocsId = idToken.claim(httpRequest, AuthService.SESSION_CLAIM);
        authService.changePassword(accountDocsId, sessionDocsId, request);
        return ResponseEntity.noContent().build();
    }

    /**
     * Endpoint #4 — sign in with an email or phone, and a password. Sets the same two cookies as #2.
     */
    @PostMapping("/sign-in")
    public ResponseEntity<MeResponse> signIn(@Valid @RequestBody SignInRequest request, HttpServletRequest httpRequest) {
        SignedIn signedIn = authService.signIn(request, httpRequest.getHeader(HttpHeaders.USER_AGENT), httpRequest.getRemoteAddr());
        return withSignInCookies(signedIn, httpRequest, signedIn.me());
    }

    /**
     * Endpoint #7 — stay signed in. No body: the session comes from the refreshtoken cookie. Sets
     * both cookies again. A refusal clears no cookie, so a second tab refreshing at the same moment
     * does not sign out the first.
     */
    @PostMapping("/refresh")
    public ResponseEntity<RefreshResponse> refresh(
            @CookieValue(name = REFRESH_COOKIE_NAME, required = false) String refreshToken,
            HttpServletRequest httpRequest) {
        SignedIn signedIn = authService.refresh(refreshToken);
        return withSignInCookies(signedIn, httpRequest,
                new RefreshResponse(signedIn.idTokenExpiresAt(), signedIn.refreshTokenExpiresAt()));
    }

    /**
     * Endpoint #8 — a signed-in owner sets up their school. Sets a new idtoken that carries the
     * school; the refresh token stays as it is.
     */
    @PostMapping("/school-setup")
    public ResponseEntity<MeResponse> setupSchool(@Valid @RequestBody SchoolSetupRequest request, HttpServletRequest httpRequest) {
        String accountDocsId = idToken.claim(httpRequest, AuthService.ACCOUNT_CLAIM);
        String sessionDocsId = idToken.claim(httpRequest, AuthService.SESSION_CLAIM);
        SignedIn signedIn = authService.setupSchool(accountDocsId, sessionDocsId, request);
        return withSignInCookies(signedIn, httpRequest, signedIn.me());
    }

    /**
     * The answer to a sign-in: the idtoken and refreshtoken cookies, and who they are. With no
     * refresh token, only the idtoken is set.
     *
     * Used by:
     * - refresh()
     * - resetPassword()
     * - setupSchool()
     * - signIn()
     * - verifyEmail()
     */
    private <T> ResponseEntity<T> withSignInCookies(SignedIn signedIn, HttpServletRequest httpRequest, T body) {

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

        ResponseCookie refreshCookie = ResponseCookie.from(REFRESH_COOKIE_NAME, signedIn.refreshToken())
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
