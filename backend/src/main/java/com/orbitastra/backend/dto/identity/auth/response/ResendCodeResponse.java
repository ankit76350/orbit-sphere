package com.orbitastra.backend.dto.identity.auth.response;

/**
 * The answer to endpoint #3. It says what really happened. Asking too soon is not an answer: it is
 * a 429 CODE_REQUESTED_TOO_OFTEN saying how long to wait.
 */
public record ResendCodeResponse(

        /** True when a new code was emailed (or, with email switched off, written to the log). */
        boolean codeSent,

        /** What happened and what to do now. */
        String nextStep) {
}
