package com.orbitastra.backend.dto.identity.staffaccess.request;

import com.orbitastra.backend.models.identity.enums.MembershipStatus;
import com.orbitastra.backend.models.identity.enums.PersonType;

/**
 * What #15 filters a school's memberships by. Every field is optional, and absent means "do not
 * filter on this".
 */
public record MembershipSearchRequest(

        /** One status: INVITED, ACTIVE, SUSPENDED or ENDED. An unknown one is a 400. Example: ACTIVE */
        MembershipStatus status,

        /** Only people who hold this role. Example: "TEACHER" */
        String roleKey,

        /** STAFF, GUARDIAN or STUDENT. Example: STAFF */
        PersonType personType,

        /** Which page, from 0. Example: 0 */
        Integer page,

        /** Rows on a page, 1 to 100. Default 20. Example: 20 */
        Integer size,

        /** Field and direction, such as "joinedAt,desc". Fields: createdAt, joinedAt, lastUsedAt, status. */
        String sort) {
}
