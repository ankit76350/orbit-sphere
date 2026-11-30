package com.orbitastra.backend.models.identity.enums;

/**
 * What a 6-digit code on a UserAccount is for. Only one code waits at a time, and a code made for
 * one purpose is refused for any other.
 */
public enum OneTimeCodePurpose {
    /** Sent after sign-up, to prove the email belongs to the person. */
    VERIFY_EMAIL,
    /** Sent on "forgot password", to let the person choose a new one. */
    RESET_PASSWORD,
    /** Given to an invited staff member, so they can set their first password. */
    INVITE
}
