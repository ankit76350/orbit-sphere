package com.orbitastra.backend.dto.identity.auth.request;

import com.orbitastra.backend.models.identity.enums.OneTimeCodePurpose;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/**
 * Asks for a new 6-digit code. Endpoint #3.
 */
public record ResendCodeRequest(

        /** Where the code goes. Example: "sunita@gmail.com" */
        @NotBlank @Email @Size(max = 254) String emailAddress,

        /** VERIFY_EMAIL (sign-up) or RESET_PASSWORD. INVITE is refused: the school sends that again. */
        @NotNull OneTimeCodePurpose purpose) {
}
