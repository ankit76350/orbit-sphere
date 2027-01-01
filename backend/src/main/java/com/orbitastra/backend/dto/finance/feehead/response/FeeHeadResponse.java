package com.orbitastra.backend.dto.finance.feehead.response;

import java.math.BigDecimal;
import java.time.Instant;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.orbitastra.backend.models.common.enums.CurrencyCode;
import com.orbitastra.backend.models.finance.config.FeeHead;
import com.orbitastra.backend.models.finance.enums.FeeCategory;
import com.orbitastra.backend.models.finance.enums.FeeFrequency;

/**
 * One fee head, as every fee head endpoint returns it.
 *
 * <p>{@code feeHeadDocsId} is what a fee structure line points at. {@code version} is needed by
 * every edit (#4). {@code nextStep} says what to do next in plain words, only on a write.
 */
public record FeeHeadResponse(
        String feeHeadDocsId,
        String headCode,
        String name,

        @JsonInclude(JsonInclude.Include.NON_NULL)
        String description,

        FeeCategory category,
        FeeFrequency frequency,

        @JsonInclude(JsonInclude.Include.NON_NULL)
        BigDecimal defaultAmount,

        CurrencyCode currencyCode,
        Boolean taxable,

        @JsonInclude(JsonInclude.Include.NON_NULL)
        BigDecimal taxRatePercent,

        Boolean refundable,
        Boolean concessionAllowed,

        @JsonInclude(JsonInclude.Include.NON_NULL)
        BigDecimal maximumConcessionPerYear,

        Boolean lateFeeApplicable,
        Integer sortOrder,
        Boolean active,
        Long version,
        Instant createdAt,
        Instant updatedAt,

        @JsonInclude(JsonInclude.Include.NON_NULL)
        String nextStep) {

    public static FeeHeadResponse fromFeeHead(FeeHead head) {
        return fromFeeHead(head, null);
    }

    public static FeeHeadResponse fromFeeHead(FeeHead head, String nextStep) {
        return new FeeHeadResponse(
                head.getId(),
                head.getHeadCode(),
                head.getName(),
                head.getDescription(),
                head.getCategory(),
                head.getFrequency(),
                head.getDefaultAmount(),
                head.getCurrencyCode(),
                head.getTaxable(),
                head.getTaxRatePercent(),
                head.getRefundable(),
                head.getConcessionAllowed(),
                head.getMaximumConcessionPerYear(),
                head.getLateFeeApplicable(),
                head.getSortOrder(),
                head.getActive(),
                head.getVersion(),
                head.getCreatedAt(),
                head.getUpdatedAt(),
                nextStep);
    }
}
