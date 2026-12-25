package com.orbitastra.backend.dto.identity.platform.request;

import jakarta.validation.constraints.NotBlank;

/**
 * Sign in to the platform: the same login and password as sign-in, plus the platform access key.
 * Endpoint #23.
 */
public record PlatformSignInRequest(

        /** One box for both. Example: "sunita@gmail.com" or "98765 43210" */
        @NotBlank String login,

        /** The password. */
        @NotBlank String password,

        /** The platform access key. The web app asks for it before showing the platform sign-in. */
        @NotBlank String accessKey) {

    /** Never prints the password or the key. */
    @Override
    public String toString() {
        return "PlatformSignInRequest[login=" + login + ", password=(hidden), accessKey=(hidden)]";
    }
}
