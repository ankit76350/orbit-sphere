package com.orbitastra.backend.dto.identity.auth.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * Chooses a new password with a reset code. Endpoint #10.
 */
public record ResetPasswordRequest(

        /** The email, or the phone for somebody whose code came from their school. Example: "sunita@gmail.com" */
        @NotBlank @Size(max = 254) String login,

        /** The 6-digit code from forgot password (#9). Example: "482913" */
        @NotBlank @Size(max = 6) String code,

        /**
         * The new password. The same rules as sign-up, checked in the service: a {@code @Size} here
         * would write the refused password into the development log.
         */
        @NotBlank String newPassword) {

    /** A record prints all its fields by default. This one leaves the code and password out. */
    @Override
    public String toString() {
        return "ResetPasswordRequest[login=" + login + ", code=(hidden), newPassword=(hidden)]";
    }
}
