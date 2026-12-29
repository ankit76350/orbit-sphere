package com.orbitastra.backend.dto.identity.staffaccess.response;

import java.time.Instant;
import java.util.List;

import com.orbitastra.backend.models.identity.enums.MembershipStatus;
import com.orbitastra.backend.models.identity.enums.PersonType;
import com.orbitastra.backend.models.identity.enums.UserAccountStatus;

/**
 * One person who can use the school (or is invited to), for #15. The membership first, then the
 * login it belongs to: the two collections the row is read from.
 */
public record MembershipRowResponse(

        // ---- the membership (school_memberships)

        /** Example: "67b11223dc3f7d0099887766" */
        String schoolMembershipDocsId,

        /** Example: STAFF */
        PersonType personType,

        /** Their Staff, Guardian or Student record. Example: "67aa15d9dc3f7d0044444444" */
        String personDocsId,

        /** Example: ["TEACHER"] */
        List<String> roleKeys,

        /** Example: ACTIVE */
        MembershipStatus status,

        /** True only for the person who set up the school. They can never be suspended or ended. Example: false */
        boolean accountOwner,

        /** When they were invited (or set up the school). Example: 2026-12-28T13:28:16Z */
        Instant invitedAt,

        /** When they accepted. Null while INVITED. Example: 2026-12-29T07:20:00Z */
        Instant joinedAt,

        /** When they last opened this school. Example: 2026-12-29T08:12:00Z */
        Instant lastUsedAt,

        /** When the status last changed, and why, when somebody gave a reason. Example: null */
        Instant statusChangedAt,

        /** Example: null */
        String statusReason,

        /** For #16, which changes this row. Example: 2 */
        Long version,

        // ---- the login (user_accounts)

        /** Example: "67b11223dc3f7d0011223344" */
        String userAccountDocsId,

        /** Example: "Priya Nair" */
        String fullName,

        /** Example: "priya@school.in" */
        String emailAddress,

        /** Example: "+91" */
        String phoneCountryCode,

        /** Example: "9876501234" */
        String phoneNumber,

        /** INVITED until they accept with #13. Example: ACTIVE */
        UserAccountStatus loginStatus,

        /** Their last good sign-in, at any school. Example: 2026-12-29T08:12:00Z */
        Instant lastLoginAt) {
}
