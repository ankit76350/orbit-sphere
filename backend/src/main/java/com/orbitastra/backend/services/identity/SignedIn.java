package com.orbitastra.backend.services.identity;

import java.time.Instant;

import com.orbitastra.backend.dto.identity.auth.response.MeResponse;

/**
 * What a service method gives the controller after signing somebody in: the body to send back,
 * and the two values the controller puts in cookies.
 *
 * <p>Not sent as JSON. The tokens only ever travel in cookies, so a script on the page cannot read
 * them.
 */
// refreshToken is null after #8 school setup: the session keeps the refresh token it has.
public record SignedIn(
        MeResponse me,
        String idToken,
        Instant idTokenExpiresAt,
        String refreshToken,
        Instant refreshTokenExpiresAt) {
}
