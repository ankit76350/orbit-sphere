package com.orbitastra.backend.models.identity.enums;

/**
 * What a OneTimeCode is for. A code made for one purpose is refused for any other.
 */
public enum OneTimeCodePurpose {
    /** Sent after sign-up, to prove the email belongs to the person. */
    VERIFY_EMAIL,
    /** Sent on "forgot password", to let the person choose a new one. */
    RESET_PASSWORD,
    /** Sent to somebody a school has invited, so they can accept. */
    INVITE
}
