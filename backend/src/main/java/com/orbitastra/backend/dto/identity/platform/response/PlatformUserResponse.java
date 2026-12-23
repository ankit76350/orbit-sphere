package com.orbitastra.backend.dto.identity.platform.response;

import java.time.Instant;

import com.orbitastra.backend.models.identity.enums.UserAccountStatus;

/**
 * One platform user. Endpoints #19 and #20.
 */
public record PlatformUserResponse(

        /** Example: "6765a1f0c2b3d4e5f6a7b8c9" */
        String userAccountDocsId,

        /** Example: "Ravi Kumar" */
        String fullName,

        /** Example: "ravi@gmail.com" */
        String emailAddress,

        /** When they became a platform user. Example: 2026-12-23T10:15:00Z */
        Instant platformUserSince,

        /** The platform user who added them. Null for the first one, set by hand. Example: "6765a1f0c2b3d4e5f6a7b8c0" */
        String platformUserAddedByDocsId,

        /** Only an ACTIVE account can sign in and use the platform pages. Example: ACTIVE */
        UserAccountStatus status) {
}
