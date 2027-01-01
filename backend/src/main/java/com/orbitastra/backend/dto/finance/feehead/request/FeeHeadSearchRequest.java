package com.orbitastra.backend.dto.finance.feehead.request;

import com.orbitastra.backend.models.finance.enums.FeeCategory;

/**
 * What finance #2 filters a school's fee heads by. Every field is optional; absent means "do not
 * filter on this". {@code ?active=} left off returns heads switched off as well as on.
 */
public record FeeHeadSearchRequest(

        /** One category, such as TUITION. Small letters are fine. */
        FeeCategory category,

        /** true for heads in use, false for heads switched off. Absent returns both. */
        Boolean active,

        /** Ignoring case, anywhere in the name or the code. Blank is absent. */
        String search,

        Integer page,
        Integer size,

        /** sortOrder, name, headCode, category, createdAt or updatedAt, with ",desc" for reversed. */
        String sort) {
}
