package com.orbitastra.backend.models.finance.enums;

import java.util.Arrays;
import java.util.Locale;
import java.util.stream.Collectors;

import com.fasterxml.jackson.annotation.JsonCreator;

/**
 * How often a fee head is charged to a student.
 *
 * <p>The frequency decides how many invoices a fee structure line produces in
 * one academic year. It does not decide the due dates; those come from the
 * installments listed on the fee structure.
 */
public enum FeeFrequency {
    /** Charged once for the whole academic year. */
    ONE_TIME,

    /** Charged every month. */
    MONTHLY,

    /** Charged every two months. */
    BI_MONTHLY,

    /** Charged every three months. */
    QUARTERLY,

    /** Charged twice in the year. */
    HALF_YEARLY,

    /** Charged once per year, but repeated in the next year. */
    ANNUAL,

    /** Charged only when someone raises it, such as a fine. */
    ON_DEMAND;

    /**
     * Reads a value the way a person types it: spaces around it are dropped and small letters
     * are fine, so "tuition" means TUITION. Used for a body (Jackson) and for a query parameter
     * (EnumQueryParamConfig), so a wrong value is refused with the same sentence on both.
     */
    @JsonCreator
    public static FeeFrequency fromValue(String value) {
        String candidate = value == null ? "" : value.trim().toUpperCase(Locale.ENGLISH);
        try {
            return valueOf(candidate);
        } catch (IllegalArgumentException e) {
            throw new IllegalArgumentException("'" + value + "' is not a fee frequency. Use "
                    + Arrays.stream(values()).map(Enum::name).collect(Collectors.joining(", ")) + ".");
        }
    }
}
