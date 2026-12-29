package com.orbitastra.backend.repositories.identity.schoolmembership;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

import com.orbitastra.backend.dto.identity.staffaccess.request.MembershipSearchRequest;
import com.orbitastra.backend.models.identity.SchoolMembership;

/**
 * The filtered read behind identity #15. Every filter is optional, which a derived query method
 * cannot express without one method per combination.
 */
public interface SchoolMembershipRepositoryCustom {

    /** One page of one school's memberships, with whichever filters were sent. */
    Page<SchoolMembership> search(String schoolId, MembershipSearchRequest request, Pageable pageable);
}
