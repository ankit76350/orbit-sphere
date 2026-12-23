package com.orbitastra.backend.dto.identity.auth.request;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * Asks for a code to choose a new password. Endpoint #9.
 */
public record ForgotPasswordRequest(

        /** The account's email, where the code goes. Example: "sunita@gmail.com" */
        @NotBlank @Email @Size(max = 254) String emailAddress) {
}
