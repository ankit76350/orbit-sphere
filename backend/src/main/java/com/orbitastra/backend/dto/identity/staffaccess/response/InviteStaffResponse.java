package com.orbitastra.backend.dto.identity.staffaccess.response;

import java.time.Instant;
import java.util.List;

import com.orbitastra.backend.models.identity.enums.MembershipStatus;

/**
 * The invite that was made or sent again, and how the code reaches the person. Endpoint #12.
 */
public record InviteStaffResponse(

        /** Their login in this school. Example: "67b11223dc3f7d0099887766" */
        String schoolMembershipDocsId,

        /** The login they will use. It may be one they already had. Example: "67b11223dc3f7d0011223344" */
        String userAccountDocsId,

        /** The staff record the invite is for. Example: "67aa15d9dc3f7d0044444444" */
        String staffDocsId,

        /** Example: "Priya Nair" */
        String fullName,

        /** INVITED until they accept with #13. Example: INVITED */
        MembershipStatus status,

        /** Example: ["TEACHER"] */
        List<String> roleKeys,

        /** True when they already had an Orbit Sphere login, so they accept with their own password. Example: false */
        boolean hadLoginAlready,

        /** True when this sent an invite again, replacing the old code. Example: false */
        boolean sentAgain,

        /** When the code stops working: 7 days. Example: 2027-01-04T10:15:00Z */
        Instant inviteExpiresAt,

        /** True only when the email really went out. Example: true */
        boolean emailed,

        /**
         * The code itself, shown to the admin only when the person has no email and no other
         * school, so the admin can hand it over. Null in every other case. Example: null
         */
        String inviteCode,

        /** What happens next, in words. Example: "We emailed priya@school.in a 6-digit code..." */
        String nextStep) {

    /** Never prints the code. */
    @Override
    public String toString() {
        return "InviteStaffResponse[schoolMembershipDocsId=" + schoolMembershipDocsId + ", status=" + status
                + ", emailed=" + emailed + ", inviteCode=" + (inviteCode == null ? "null" : "(hidden)") + "]";
    }
}
