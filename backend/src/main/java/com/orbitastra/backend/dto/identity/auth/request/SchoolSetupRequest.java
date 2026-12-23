package com.orbitastra.backend.dto.identity.auth.request;

import java.time.LocalDate;

import com.orbitastra.backend.models.common.enums.CountryCode;
import com.orbitastra.backend.models.common.enums.Gender;
import com.orbitastra.backend.models.common.enums.SchoolLocale;
import com.orbitastra.backend.models.common.enums.SchoolTimeZone;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Past;
import jakarta.validation.constraints.Size;

/**
 * The school, and the owner's own details for their Staff record. Endpoint #8.
 */
public record SchoolSetupRequest(

        /** The school to make. */
        @NotNull @Valid SchoolDetails school,

        /** What a Staff record needs that sign-up did not ask. */
        @NotNull @Valid OwnerDetails you) {

    /**
     * The same fields and rules as creating a school on the platform (core #1), without
     * {@code accountHolderName}, {@code phoneNumber} and {@code emailAddress}: those come from the
     * signed-in account, because the person setting up the school is its account holder.
     */
    public record SchoolDetails(
            /** Example: "Green Valley School" */
            @NotBlank @Size(max = 200) String schoolName,
            /** Example: "green-valley". Lower case, digits and hyphens. */
            @NotBlank @Size(max = 63) String subdomain,
            @NotNull SchoolLocale defaultLocale,
            @NotNull SchoolTimeZone defaultTimeZone,
            @NotNull CountryCode countryCode,
            @Size(max = 200) String addressLine,
            @Size(max = 100) String city,
            @Size(max = 100) String stateOrProvince,
            @Size(max = 20) String postalCode) {
    }

    /** The owner, as a member of staff. */
    public record OwnerDetails(
            /** Example: "1980-04-12" */
            @NotNull @Past LocalDate dateOfBirth,
            @NotNull Gender gender,
            /** Needed with phoneNumber. Example: "+91" */
            @Size(max = 5) String phoneCountryCode,
            /** Used only when the account has no phone. Digits only. Example: "9876501234" */
            @Size(max = 30) String phoneNumber,
            /** Used only when the account has no email. Example: "sunita@gmail.com" */
            @Email @Size(max = 254) String emailAddress) {
    }
}
