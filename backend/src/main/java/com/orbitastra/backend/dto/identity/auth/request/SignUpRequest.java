package com.orbitastra.backend.dto.identity.auth.request;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * A school owner making their own login. Endpoint #1.
 *
 * <p><b>Nothing about a school is asked here.</b> The school comes later, at "set up your school".
 */
public record SignUpRequest(

        /** The person's own name, not the school's. Example: "Sunita Rao" */
        @NotBlank @Size(max = 120) String fullName,

        /** Needed, because the 6-digit code goes here. Example: "sunita@gmail.com" */
        @NotBlank @Email @Size(max = 254) String emailAddress,

        /** Needed when phoneNumber is given. Example: "+91" */
        @Size(max = 5) String phoneCountryCode,

        /** Optional. Digits only, without the country code. Example: "9876501234" */
        @Size(max = 30) String phoneNumber,

        /**
         * At least 8 characters.
         *
         * <p><b>The length is checked in the service, not with {@code @Size} here.</b> When a
         * {@code @Size} fails, Spring writes the value it refused into the development log, and a
         * password must never be written anywhere.
         */
        @NotBlank String password) {

    /** Tidied before the checks run, so a space pasted after the email does not refuse it. */
    public SignUpRequest {
        emailAddress = emailAddress == null ? null : emailAddress.trim();
    }

    /** A record prints all its fields by default. This one leaves the password out. */
    @Override
    public String toString() {
        return "SignUpRequest[fullName=" + fullName + ", emailAddress=" + emailAddress
                + ", phoneCountryCode=" + phoneCountryCode + ", phoneNumber=" + phoneNumber
                + ", password=(hidden)]";
    }
}
