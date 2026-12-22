package com.orbitastra.backend.dto.identity.auth.response;

import java.util.List;

import com.orbitastra.backend.models.identity.enums.MembershipStatus;
import com.orbitastra.backend.models.identity.enums.PersonType;

/** One school the person belongs to, as #5 and every sign-in list it. */
public record MembershipResponse(
        String schoolMembershipDocsId,
        String schoolId,
        String schoolName,
        String subdomain,
        PersonType personType,
        String personDocsId,
        List<String> roleKeys,
        MembershipStatus status,
        /** True for the school's account holder, who set it up. */
        Boolean accountOwner) {
}
