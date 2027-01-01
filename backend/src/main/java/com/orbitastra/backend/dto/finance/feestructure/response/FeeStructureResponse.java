package com.orbitastra.backend.dto.finance.feestructure.response;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.orbitastra.backend.models.common.enums.CurrencyCode;
import com.orbitastra.backend.models.finance.config.FeeHead;
import com.orbitastra.backend.models.finance.config.FeeStructure;
import com.orbitastra.backend.models.finance.config.embedded.FeeInstallment;
import com.orbitastra.backend.models.finance.config.embedded.FeeStructureLine;
import com.orbitastra.backend.models.finance.enums.FeeFrequency;
import com.orbitastra.backend.models.finance.enums.FeeStructureStatus;

/**
 * One fee structure, as every fee structure endpoint returns it: the plan, its lines with the
 * fee head each one charges, and its parts.
 *
 * <p>Each line carries the head's code and name read from {@code fee_heads}, so a screen can show
 * "TUITION · Tuition Fee" without a second call, and {@code yearlyAmount}: the line's amount
 * times how many times a year its frequency comes round. {@code className} is read from
 * {@code school_classes}, and is absent when the plan is for every class.
 */
public record FeeStructureResponse(
        String feeStructureDocsId,
        String academicYear,
        String structureCode,
        String name,

        @JsonInclude(JsonInclude.Include.NON_NULL)
        String classDocsId,

        @JsonInclude(JsonInclude.Include.NON_NULL)
        String className,

        FeeStructureStatus status,
        CurrencyCode currencyCode,
        LocalDate effectiveFrom,
        LocalDate effectiveUntil,
        BigDecimal annualTotal,
        List<LineResponse> lines,
        List<InstallmentResponse> installments,

        @JsonInclude(JsonInclude.Include.NON_NULL)
        String approvedByDocsId,

        @JsonInclude(JsonInclude.Include.NON_NULL)
        Instant approvedAt,

        @JsonInclude(JsonInclude.Include.NON_NULL)
        String supersededByStructureDocsId,

        @JsonInclude(JsonInclude.Include.NON_NULL)
        String changeReason,

        Long version,
        Instant createdAt,
        Instant updatedAt,

        @JsonInclude(JsonInclude.Include.NON_NULL)
        String nextStep) {

    /** One charge, with the fee head it points at. */
    public record LineResponse(
            Integer lineNo,
            String feeHeadDocsId,

            @JsonInclude(JsonInclude.Include.NON_NULL)
            String feeHeadCode,

            @JsonInclude(JsonInclude.Include.NON_NULL)
            String feeHeadName,

            BigDecimal amount,
            FeeFrequency frequency,
            Integer timesAYear,
            BigDecimal yearlyAmount,
            Boolean mandatory,
            Boolean concessionAllowed,

            @JsonInclude(JsonInclude.Include.NON_NULL)
            String remarks) {
    }

    /** One due date. */
    public record InstallmentResponse(
            Integer installmentNo,
            String label,

            @JsonInclude(JsonInclude.Include.NON_NULL)
            String termDocsId,

            LocalDate dueDate,

            @JsonInclude(JsonInclude.Include.NON_NULL)
            LocalDate invoiceDate,

            @JsonInclude(JsonInclude.Include.NON_NULL)
            BigDecimal sharePercent,

            @JsonInclude(JsonInclude.Include.NON_NULL)
            BigDecimal fixedAmount,

            @JsonInclude(JsonInclude.Include.NON_NULL)
            Integer graceDays,

            @JsonInclude(JsonInclude.Include.NON_NULL)
            BigDecimal lateFeeAmount) {
    }

    /**
     * Builds the answer from the saved plan and what was read around it.
     *
     * @param headsById   the fee heads the lines point at, by id; a line whose head is missing
     *                    from the map shows no code or name
     * @param timesAYear  how many times a year each line's frequency comes round, by line number
     * @param className   the class's name, or null when the plan is for every class
     */
    public static FeeStructureResponse fromFeeStructure(FeeStructure structure, Map<String, FeeHead> headsById,
            Map<Integer, Integer> timesAYear, String className, String nextStep) {
        List<LineResponse> lines = structure.getLines().stream().map(line -> toLine(line, headsById, timesAYear)).toList();
        List<InstallmentResponse> parts = structure.getInstallments().stream().map(FeeStructureResponse::toPart).toList();
        return new FeeStructureResponse(
                structure.getId(),
                structure.getAcademicYear(),
                structure.getStructureCode(),
                structure.getName(),
                structure.getClassDocsId(),
                className,
                structure.getStatus(),
                structure.getCurrencyCode(),
                structure.getEffectiveFrom(),
                structure.getEffectiveUntil(),
                structure.getAnnualTotal(),
                lines,
                parts,
                structure.getApprovedByDocsId(),
                structure.getApprovedAt(),
                structure.getSupersededByStructureDocsId(),
                structure.getChangeReason(),
                structure.getVersion(),
                structure.getCreatedAt(),
                structure.getUpdatedAt(),
                nextStep);
    }

    private static LineResponse toLine(FeeStructureLine line, Map<String, FeeHead> headsById,
            Map<Integer, Integer> timesAYear) {
        FeeHead head = headsById.get(line.getFeeHeadDocsId());
        Integer times = timesAYear.get(line.getLineNo());
        BigDecimal yearly = times == null ? null : line.getAmount().multiply(BigDecimal.valueOf(times));
        return new LineResponse(
                line.getLineNo(),
                line.getFeeHeadDocsId(),
                head == null ? null : head.getHeadCode(),
                head == null ? null : head.getName(),
                line.getAmount(),
                line.getFrequency(),
                times,
                yearly,
                line.getMandatory(),
                line.getConcessionAllowed(),
                line.getRemarks());
    }

    private static InstallmentResponse toPart(FeeInstallment part) {
        return new InstallmentResponse(
                part.getInstallmentNo(),
                part.getLabel(),
                part.getTermDocsId(),
                part.getDueDate(),
                part.getInvoiceDate(),
                part.getSharePercent(),
                part.getFixedAmount(),
                part.getGraceDays(),
                part.getLateFeeAmount());
    }
}
