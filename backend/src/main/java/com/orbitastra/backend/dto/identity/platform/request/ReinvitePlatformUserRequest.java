package com.orbitastra.backend.dto.identity.platform.request;

import jakarta.validation.constraints.NotBlank;

/**
 * Sends the invite again, with a new password. Endpoint #22.
 */
public record ReinvitePlatformUserRequest(

        /** A new first password, chosen by the admin. The same rules as sign-up. The old one stops working. */
        @NotBlank String password) {

    /** Never prints the password. */
    @Override
    public String toString() {
        return "ReinvitePlatformUserRequest[password=(hidden)]";
    }
}
