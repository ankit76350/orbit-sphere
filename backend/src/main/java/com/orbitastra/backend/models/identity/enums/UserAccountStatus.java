package com.orbitastra.backend.models.identity.enums;

/**
 * Whether a login can be used at all. Whether it can be used in one particular school is
 * MembershipStatus.
 *
 * <p>There is no LOCKED status. Too many wrong passwords sets {@code UserAccount.lockedUntil},
 * which clears by itself, and keeping the same fact in two places would let them disagree.
 */
public enum UserAccountStatus {

    /** Signed up, but has not yet entered the code sent to their email. */
    PENDING_VERIFICATION,

    /** Made by a school's invite. The person has not set a password yet. */
    INVITED,

    /** Working normally. */
    ACTIVE,

    /** Turned off by the platform for now. A school cannot do this; it suspends the membership. */
    SUSPENDED,

    /** Closed for good. */
    DISABLED
}
