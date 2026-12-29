package com.orbitastra.backend.dto.identity.auth.request;

import jakarta.validation.constraints.NotBlank;

/**
 * Accepts a school's invite with the code. Endpoint #13.
 *
 * <p>The password means two different things. Somebody new chooses it here, for their new login.
 * Somebody who already had a login types their own, so an invite can never change it.
 */
public record AcceptInviteRequest(

        /** The email or phone the school invited. Example: "priya@school.in" */
        @NotBlank String login,

        /** The 6 digits from the invite. Text, so "048213" keeps its zero. */
        @NotBlank String code,

        /** A new password for a new login, or their own for a login they already had. */
        @NotBlank String password) {

    /** A record prints all its fields by default. This one leaves the code and password out. */
    @Override
    public String toString() {
        return "AcceptInviteRequest[login=" + login + ", code=(hidden), password=(hidden)]";
    }
}
