package com.orbitastra.backend.dto.identity.auth.request;

import jakarta.validation.constraints.NotBlank;

/**
 * Changes the password while signed in. Endpoint #11.
 */
public record ChangePasswordRequest(

        /** The password now, so somebody who finds an open laptop cannot take the account. */
        @NotBlank String currentPassword,

        /**
         * The new password. The same rules as sign-up, checked in the service: a {@code @Size} here
         * would write the refused password into the development log.
         */
        @NotBlank String newPassword) {

    /** A record prints all its fields by default. This one leaves both passwords out. */
    @Override
    public String toString() {
        return "ChangePasswordRequest[currentPassword=(hidden), newPassword=(hidden)]";
    }
}
