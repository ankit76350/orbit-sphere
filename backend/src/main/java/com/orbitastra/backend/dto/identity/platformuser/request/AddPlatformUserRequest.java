package com.orbitastra.backend.dto.identity.platformuser.request;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * Makes an existing account a platform user. Endpoint #19.
 */
public record AddPlatformUserRequest(

        /** The email of an ACTIVE account. Example: "ravi@gmail.com" */
        @NotBlank @Email @Size(max = 254) String emailAddress) {
}
