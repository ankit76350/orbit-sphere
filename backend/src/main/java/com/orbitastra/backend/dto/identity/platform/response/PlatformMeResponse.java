package com.orbitastra.backend.dto.identity.platform.response;

import java.time.Instant;

/**
 * The platform user who is signed in. Endpoint #18.
 */
public record PlatformMeResponse(

        /** Example: "6765a1f0c2b3d4e5f6a7b8c9" */
        String userAccountDocsId,

        /** Example: "Sunita Rao" */
        String fullName,

        /** Example: "sunita@gmail.com" */
        String emailAddress,

        /** When they became a platform user. Example: 2026-12-23T06:20:00Z */
        Instant platformUserSince,

        /**
         * True until they choose their own password. A platform user added with #19 starts with the
         * password the admin emailed, so the web app asks for a new one before anything else.
         * Example: false
         */
        boolean mustChangePassword) {
}
