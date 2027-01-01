package com.orbitastra.backend.dto.finance.feehead.request;

import java.math.BigDecimal;

import com.orbitastra.backend.models.common.enums.CurrencyCode;
import com.orbitastra.backend.models.finance.enums.FeeCategory;
import com.orbitastra.backend.models.finance.enums.FeeFrequency;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/**
 * Edits to one fee head. Finance endpoint #4.
 *
 * <p>Every field but {@code version} is optional, and absent means "leave it alone". A request
 * with only a version is {@code 400 NOTHING_TO_UPDATE}, so a form with a bug finds out.
 *
 * <pre>
 * "description": ""    clears it
 * "name": ""           400 FEE_HEAD_NAME_REQUIRED
 * "headCode": "X"      400 FEE_HEAD_CODE_FIXED unless it is the code the head already has
 * "active": false      switches it off: no new fee structure may use it; old bills stay
 * any field: null      leaves it (same as absent)
 * </pre>
 *
 * <p>After the edit the head must still make sense: taxable with no rate is
 * {@code 400 TAX_RATE_REQUIRED}; a head that is not taxable keeps no rate, and one that allows no
 * concession keeps no yearly limit.
 */
public record FeeHeadUpdateRequest(

        /** The code cannot change. Sent back as it is, it is ignored; a different one is 400 FEE_HEAD_CODE_FIXED. */
        @Size(max = 40) String headCode,

        /** A new name. Blank is refused, not a clear. */
        @Size(max = 120) String name,

        /** New text, or {@code ""} to remove what it has. */
        @Size(max = 500) String description,

        FeeCategory category,

        FeeFrequency frequency,

        /** A new starting amount, 0 or more, two decimal places. */
        @DecimalMin("0") @Digits(integer = 12, fraction = 2) BigDecimal defaultAmount,

        CurrencyCode currencyCode,

        Boolean taxable,

        /** 0 to 100, two places. Kept only while the head is taxable. */
        @DecimalMin("0") @DecimalMax("100") @Digits(integer = 3, fraction = 2) BigDecimal taxRatePercent,

        Boolean refundable,

        Boolean concessionAllowed,

        /** 0 or more, two places. Kept only while a concession is allowed. */
        @DecimalMin("0") @Digits(integer = 12, fraction = 2) BigDecimal maximumConcessionPerYear,

        Boolean lateFeeApplicable,

        @Min(0) Integer sortOrder,

        /** false switches the head off for new fee structures; true switches it back on. */
        Boolean active,

        /** From #2 or #3. The edit is refused when somebody changed the head since. */
        @NotNull Long version) {

    /** Whether the request asks for nothing but a version. */
    public boolean isEmpty() {
        return headCode == null && name == null && description == null && category == null
                && frequency == null && defaultAmount == null && currencyCode == null && taxable == null
                && taxRatePercent == null && refundable == null && concessionAllowed == null
                && maximumConcessionPerYear == null && lateFeeApplicable == null && sortOrder == null
                && active == null;
    }
}
