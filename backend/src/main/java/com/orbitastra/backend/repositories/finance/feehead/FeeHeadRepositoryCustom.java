package com.orbitastra.backend.repositories.finance.feehead;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

import com.orbitastra.backend.dto.finance.feehead.request.FeeHeadSearchRequest;
import com.orbitastra.backend.models.finance.config.FeeHead;

/** The one read a derived method name cannot express: three optional filters in any combination. */
public interface FeeHeadRepositoryCustom {

    /** One page of a school's fee heads, filtered and ordered in the database. */
    Page<FeeHead> search(String schoolId, FeeHeadSearchRequest request, Pageable pageable);
}
