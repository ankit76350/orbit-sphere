package com.orbitastra.backend.dto.identity.auth.response;

import java.time.Instant;

/**
 * The answer to endpoint #7. The new tokens themselves are in the cookies, never in the body.
 */
public record RefreshResponse(

        /** When the new idtoken runs out, so the app knows when to refresh again. */
        Instant idTokenExpiresAt,

        /** When this sign-in ends if the app is not used again before then. */
        Instant signInExpiresAt) {
}
