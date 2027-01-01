package com.orbitastra.backend.dto.finance.feestructure.response;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.orbitastra.backend.models.common.enums.CurrencyCode;
import com.orbitastra.backend.models.finance.config.FeeStructure;
import com.orbitastra.backend.models.finance.enums.FeeStructureStatus;

/**
 * One fee structure as a row of the year's list (finance #6): the plan without its lines and
 * parts, which #7 shows in full. Counts stand in for them, so a list can say "2 lines, 4 parts".
 */
public record FeeStructureRowResponse(
        String feeStructureDocsId,
        String academicYear,
        String structureCode,
        String name,

        @JsonInclude(JsonInclude.Include.NON_NULL)
        String classDocsId,

        FeeStructureStatus status,
        CurrencyCode currencyCode,
        LocalDate effectiveFrom,
        LocalDate effectiveUntil,
        BigDecimal annualTotal,
        Integer lineCount,
        Integer installmentCount,
        Long version,
        Instant createdAt,
        Instant updatedAt) {

    public static FeeStructureRowResponse fromFeeStructure(FeeStructure structure) {
        return new FeeStructureRowResponse(
                structure.getId(),
                structure.getAcademicYear(),
                structure.getStructureCode(),
                structure.getName(),
                structure.getClassDocsId(),
                structure.getStatus(),
                structure.getCurrencyCode(),
                structure.getEffectiveFrom(),
                structure.getEffectiveUntil(),
                structure.getAnnualTotal(),
                structure.getLines() == null ? 0 : structure.getLines().size(),
                structure.getInstallments() == null ? 0 : structure.getInstallments().size(),
                structure.getVersion(),
                structure.getCreatedAt(),
                structure.getUpdatedAt());
    }
}
