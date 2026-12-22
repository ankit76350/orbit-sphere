package com.orbitastra.backend.dto.identity.auth.request;

import jakarta.validation.constraints.NotBlank;

/**
 * The emailed code, to finish signing up. Endpoint #2.
 *
 * <p><b>The password is asked as well as the code.</b> Without it, somebody could sign up with your
 * email and their own password, and you would open the account for them by entering the code.
 */
public record VerifyEmailRequest(

        /** The email used at sign-up. Example: "sunita@gmail.com" */
        @NotBlank String emailAddress,

        /** The 6 digits from the email. Text, so "048213" keeps its zero. */
        @NotBlank String code,

        /** The password chosen at sign-up. */
        @NotBlank String password) {

    /** A record prints all its fields by default. This one leaves the code and password out. */
    @Override
    public String toString() {
        return "VerifyEmailRequest[emailAddress=" + emailAddress + ", code=(hidden), password=(hidden)]";
    }
}
