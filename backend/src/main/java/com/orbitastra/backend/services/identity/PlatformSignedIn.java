package com.orbitastra.backend.services.identity;

import com.orbitastra.backend.dto.identity.platform.response.PlatformMeResponse;

/**
 * What platform sign-in (#23) hands the controller: who signed in, and the tokens to set as
 * cookies. The tokens are exactly those of sign-in (#4).
 */
public record PlatformSignedIn(
        PlatformMeResponse me,
        SignedIn tokens) {
}
