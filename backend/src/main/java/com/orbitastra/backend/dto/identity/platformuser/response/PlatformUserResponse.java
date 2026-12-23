package com.orbitastra.backend.dto.identity.platformuser.response;

import java.time.Instant;

/**
 * The account that was just made a platform user. Endpoint #19.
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

        /** The platform user who added them. Example: "6765a1f0c2b3d4e5f6a7b8c0" */
        String platformUserAddedByDocsId) {
}
