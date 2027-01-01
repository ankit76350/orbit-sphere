package com.orbitastra.backend.dto.finance.feestructure.request;

import com.orbitastra.backend.models.finance.enums.FeeStructureStatus;

/**
 * What finance #6 filters a year's fee structures by. Every field is optional; absent means "do
 * not filter on this".
 */
public record FeeStructureSearchRequest(

        /** One class, by id. Absent returns every class's plans and the plans for every class. */
        String classDocsId,

        /** One status: DRAFT, ACTIVE, SUPERSEDED, RETIRED. Small letters are fine. Absent returns all. */
        FeeStructureStatus status,

        /** Ignoring case, anywhere in the name or the code. Blank is absent. */
        String search,
        Integer page,
        Integer size,

        /** structureCode, name, status, annualTotal, effectiveFrom, createdAt or updatedAt, with ",desc" for reversed. */
        String sort) {
}
