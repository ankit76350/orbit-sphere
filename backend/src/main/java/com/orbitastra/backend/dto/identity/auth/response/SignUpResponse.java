package com.orbitastra.backend.dto.identity.auth.response;

import com.orbitastra.backend.models.identity.enums.UserAccountStatus;

/** What endpoint #1 answers. It never holds the code or anything about the password. */
public record SignUpResponse(

        String userAccountDocsId,

        /** Always PENDING_VERIFICATION. The code has to be entered before they can sign in. */
        UserAccountStatus status,

        /** False when the email could not be sent, or when email is switched off. nextStep says which. */
        Boolean codeEmailed,

        String nextStep) {
}
