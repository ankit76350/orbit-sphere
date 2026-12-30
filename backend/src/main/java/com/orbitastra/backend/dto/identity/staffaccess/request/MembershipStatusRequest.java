package com.orbitastra.backend.dto.identity.staffaccess.request;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/**
 * Suspends, resumes or ends somebody's use of the school. Endpoint #16. The same body for all three.
 */
public record MembershipStatusRequest(

        /**
         * Why. Required to suspend or end, optional to resume. Kept on the membership as statusReason,
         * and shown in the list (#15). Example: "Left the school in December."
         */
        @Size(max = 500) String reason,

        /** The version from the list (#15). An older one is 409 CONCURRENT_MODIFICATION. Example: 2 */
        @NotNull Long version) {
}
