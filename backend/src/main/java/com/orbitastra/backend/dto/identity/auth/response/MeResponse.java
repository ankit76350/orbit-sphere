package com.orbitastra.backend.dto.identity.auth.response;

import java.util.List;

import com.orbitastra.backend.models.identity.enums.UserAccountStatus;

/**
 * Who is signed in. Returned by #5, and by every endpoint that signs somebody in, so the app gets
 * the same shape whichever way the person arrived.
 */
public record MeResponse(

        String userAccountDocsId,

        String fullName,

        String emailAddress,

        /** Example: "+91". Null when they have no phone. */
        String phoneCountryCode,

        /** Without the country code. Example: "9876501234" */
        String phoneNumber,

        UserAccountStatus status,

        /** The school open now, or null when none is. */
        MembershipResponse current,

        /** Every school they belong to. Empty for a new owner. */
        List<MembershipResponse> memberships,

        /** True when they belong to no school. The app then shows "Set up your school". */
        Boolean needsSchoolSetup,

        /** True means ask for a new password before anything else. */
        Boolean mustChangePassword,

        /** True for somebody who runs the platform. The app then shows the platform menu. */
        Boolean platformUser) {
}
