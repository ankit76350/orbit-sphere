package com.orbitastra.backend.dto.identity.platform.response;

import java.time.Instant;

import com.orbitastra.backend.models.identity.enums.UserAccountStatus;

/**
 * The new platform user, and whether the email went out. Endpoint #19.
 */
public record AddPlatformUserResponse(

        /** Example: "6765a1f0c2b3d4e5f6a7b8d1" */
        String userAccountDocsId,

        /** Example: "Ravi Kumar" */
        String fullName,

        /** Example: "ravi@gmail.com" */
        String emailAddress,

        /** PENDING_VERIFICATION until they enter the emailed code. Example: PENDING_VERIFICATION */
        UserAccountStatus status,

        /** Example: 2026-12-23T10:15:00Z */
        Instant platformUserSince,

        /** The platform user who added them. Example: "6765a1f0c2b3d4e5f6a7b8c9" */
        String platformUserAddedByDocsId,

        /** True only when the email really went out. Example: true */
        boolean emailSent,

        /** What happens next, in words. Example: "We emailed ravi@gmail.com their password and a 6-digit code..." */
        String nextStep) {
}
