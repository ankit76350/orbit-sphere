package com.orbitastra.backend.dto.finance.feestructure.request;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

import com.orbitastra.backend.models.common.enums.CurrencyCode;
import com.orbitastra.backend.models.finance.enums.FeeFrequency;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/**
 * A new fee structure, as a draft: what one class pays in one year, and when. Finance endpoint #5.
 *
 * <p>The year comes from the path and the school from the sign-in. The lines say what is charged
 * (a fee head and the amount this class pays); the parts say when it has to be paid. A line's
 * {@code lineNo} and a part's {@code installmentNo} are not sent: they are the position in the
 * list, counted from 1.
 *
 * <p><b>Only the shape is checked here.</b> Whether the parts add up (shares to 100, or fixed
 * amounts to the year's total) is checked when the draft is switched on (#9), so a half-done
 * draft can be saved and finished later.
 *
 * <p><b>No {@code status}.</b> A new structure is always a DRAFT. <b>No {@code changeReason}:</b>
 * that belongs to a new version of an existing structure (#10).
 */
public record FeeStructureCreateRequest(

        /**
         * The school's own key for this plan, unique in the year: letters, digits and underscores,
         * stored in capitals. "PRIMARY_DAY", "CLASS_5_HOSTEL". Never changed once made.
         */
        @NotBlank @Size(max = 40) String structureCode,

        /** What staff read. "Primary Day Scholar Fees". Can be reworded any time. */
        @NotBlank @Size(max = 120) String name,

        /** The class this plan is for, in this year. Left out means every class in the year. */
        @Size(max = 60) String classDocsId,

        /** Which money. Left out means INR. */
        CurrencyCode currencyCode,

        /** First date bills may be made from it. Left out means the year's first day. */
        LocalDate effectiveFrom,

        /** Last date bills may be made from it. Left out means the year's last day. */
        LocalDate effectiveUntil,

        /** What is charged: at least one line. */
        @NotEmpty @Valid List<LineRequest> lines,

        /** When it is paid: at least one part. */
        @NotEmpty @Valid List<InstallmentRequest> installments) {

    /** One charge on the plan. */
    public record LineRequest(

            /** The fee head, by its id from the fee head list (#2). Must be switched on. */
            @NotBlank @Size(max = 60) String feeHeadDocsId,

            /**
             * What this class pays each time the charge comes round, 0 or more, two places. Wins
             * over the head's starting amount.
             */
            @NotNull @DecimalMin("0") @Digits(integer = 12, fraction = 2) BigDecimal amount,

            /** How often, when it differs from the head's. Left out means the head's own. */
            FeeFrequency frequency,

            /** false when a family may choose not to take it, such as transport. Left out means true. */
            Boolean mandatory,

            /** Whether a discount may reduce this line. Left out means true. */
            Boolean concessionAllowed,

            /** Why this class pays a different amount. */
            @Size(max = 300) String remarks) {
    }

    /** One due date on the plan. Exactly one of {@code sharePercent} and {@code fixedAmount}. */
    public record InstallmentRequest(

            /** What parents see. "Term 1 - April to June". */
            @NotBlank @Size(max = 80) String label,

            /** The term this part lines up with, by its id. Left out when the school does not bill by term. */
            @Size(max = 60) String termDocsId,

            /** The date the money has to reach the school by. Inside the year. */
            @NotNull LocalDate dueDate,

            /** The date the bills for this part go out. Left out means whenever they are made. Not after the due date. */
            LocalDate invoiceDate,

            /** This part's share of the year's total, 0 to 100, two places. Every part uses shares, or none does. */
            @DecimalMin("0") @DecimalMax("100") @Digits(integer = 3, fraction = 2) BigDecimal sharePercent,

            /** This part's exact amount, 0 or more, two places, instead of a share. */
            @DecimalMin("0") @Digits(integer = 12, fraction = 2) BigDecimal fixedAmount,

            /** Days after the due date before a late fee may start. Left out means none. */
            @Min(0) Integer graceDays,

            /** The late-payment charge once the grace days run out. Left out means none. */
            @DecimalMin("0") @Digits(integer = 12, fraction = 2) BigDecimal lateFeeAmount) {
    }
}
