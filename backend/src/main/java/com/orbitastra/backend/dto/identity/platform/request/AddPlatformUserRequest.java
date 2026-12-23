package com.orbitastra.backend.dto.identity.platform.request;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * Makes a new account that is a platform user. Endpoint #19.
 */
public record AddPlatformUserRequest(

        /** Example: "Ravi Kumar" */
        @NotBlank @Size(max = 120) String fullName,

        /** Must not belong to any account yet. The password and a code are emailed here. Example: "ravi@gmail.com" */
        @NotBlank @Email @Size(max = 254) String emailAddress,

        /** The first password, chosen by the admin. The same rules as sign-up. They must change it after signing in. */
        @NotBlank String password) {

    /** Never prints the password. */
    @Override
    public String toString() {
        return "AddPlatformUserRequest[fullName=" + fullName + ", emailAddress=" + emailAddress
                + ", password=(hidden)]";
    }
}
