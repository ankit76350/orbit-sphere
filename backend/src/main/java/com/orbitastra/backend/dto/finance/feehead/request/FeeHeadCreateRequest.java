package com.orbitastra.backend.dto.finance.feehead.request;

import java.math.BigDecimal;

import com.orbitastra.backend.models.common.enums.CurrencyCode;
import com.orbitastra.backend.models.finance.enums.FeeCategory;
import com.orbitastra.backend.models.finance.enums.FeeFrequency;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/**
 * A new fee head: one thing the school charges for. Finance endpoint #1.
 *
 * <p>The code and the name are given by the school. The code is never worked out from the name,
 * because the name can be reworded any time and the code is what fee structures and bills point
 * at.
 *
 * <p><b>No {@code active}.</b> A new head starts switched on; #4 switches it off.
 * <b>No {@code schoolId}.</b> The school comes from the sign-in, never from the body.
 */
public record FeeHeadCreateRequest(

        /**
         * The school's own key for this charge, unique in the school: letters, digits and
         * underscores, stored in capitals. "TUITION", "LIBRARY_LATE_FINE".
         */
        @NotBlank @Size(max = 40) String headCode,

        /** What staff and parents read. "Tuition Fee". */
        @NotBlank @Size(max = 120) String name,

        /** A longer note for staff saying when this charge is used. */
        @Size(max = 500) String description,

        /** Which group it belongs to, for reports: TUITION, TRANSPORT, FINE and so on. */
        @NotNull FeeCategory category,

        /** How often it is normally charged: MONTHLY, QUARTERLY, ONE_TIME, ON_DEMAND and so on. */
        @NotNull FeeFrequency frequency,

        /** A starting amount, to two decimal places. A fee structure decides what a class really pays. */
        @DecimalMin("0") @Digits(integer = 12, fraction = 2) BigDecimal defaultAmount,

        /** Which money. Left out means INR. */
        CurrencyCode currencyCode,

        /** Whether tax is added on top. Left out means no. */
        Boolean taxable,

        /** The tax as a share, 0 to 100, needed when taxable is true. "18.00". */
        @DecimalMin("0") @DecimalMax("100") @Digits(integer = 3, fraction = 2) BigDecimal taxRatePercent,

        /** Whether money taken under this head can be given back. Left out means no. */
        Boolean refundable,

        /** Whether a discount or scholarship may reduce it. Left out means yes. */
        Boolean concessionAllowed,

        /**
         * The most discount one student can get on this head in one year, to two decimal places.
         * Left out means no limit.
         */
        @DecimalMin("0") @Digits(integer = 12, fraction = 2) BigDecimal maximumConcessionPerYear,

        /** Whether a late-payment charge may be added when it is not paid on time. Left out means yes. */
        Boolean lateFeeApplicable,

        /** Where it sits in lists and on a bill; a smaller number comes first. Left out means 0. */
        @Min(0) Integer sortOrder) {
}
