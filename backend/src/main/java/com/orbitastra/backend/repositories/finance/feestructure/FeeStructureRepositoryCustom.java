package com.orbitastra.backend.repositories.finance.feestructure;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

import com.orbitastra.backend.dto.finance.feestructure.request.FeeStructureSearchRequest;
import com.orbitastra.backend.models.finance.config.FeeStructure;

/** The one read a derived method name cannot express: three optional filters in any combination. */
public interface FeeStructureRepositoryCustom {

    /** One page of a school's fee structures in one year, filtered and ordered in the database. */
    Page<FeeStructure> search(String schoolId, String academicYear, FeeStructureSearchRequest request, Pageable pageable);
}
