package com.orbitastra.backend.repositories.finance.feeinvoice;

import java.util.Map;

/** The reads a derived method name cannot express. */
public interface FeeInvoiceRepositoryCustom {

    /**
     * How many bills one fee structure has made, per part: installment number to count, voided
     * bills left out. A part with no bills is simply absent from the map.
     */
    Map<Integer, Long> countByInstallment(String schoolId, String feeStructureDocsId);
}
