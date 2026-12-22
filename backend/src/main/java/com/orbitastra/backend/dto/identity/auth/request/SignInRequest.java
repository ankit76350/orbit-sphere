package com.orbitastra.backend.dto.identity.auth.request;

import jakarta.validation.constraints.NotBlank;

/**
 * An email or phone, and a password. Endpoint #4.
 */
public record SignInRequest(

        /** One box for both. Example: "sunita@gmail.com" or "98765 43210" */
        @NotBlank String login,

        /** The password. */
        @NotBlank String password) {

    /** A record prints all its fields by default. This one leaves the password out. */
    @Override
    public String toString() {
        return "SignInRequest[login=" + login + ", password=(hidden)]";
    }
}
