package com.orbitastra.backend.models.finance.enums;

import java.util.Arrays;
import java.util.Locale;
import java.util.stream.Collectors;

import com.fasterxml.jackson.annotation.JsonCreator;

/**
 * Broad grouping of what a FeeHead charges for.
 *
 * <p>This is only for grouping and reporting. The amount, how often it is
 * charged and the tax rate all live on the FeeHead itself.
 */
public enum FeeCategory {
    /** Regular teaching fee. */
    TUITION,

    /** One-time charge collected when a student joins. */
    ADMISSION,

    /** Charge for conducting exams. */
    EXAMINATION,

    /** School bus or van charge. */
    TRANSPORT,

    /** Boarding charge for hostel students. */
    HOSTEL,

    /** Food charge for mess or canteen service. */
    MESS,

    /** Library membership charge. */
    LIBRARY,

    /** Science or computer lab charge. */
    LABORATORY,

    /** Sports, clubs, trips and other activity charges. */
    ACTIVITY,

    /** Uniform, books and other items sold by the school. */
    MATERIAL,

    /** Refundable money held by the school, such as a caution deposit. */
    DEPOSIT,

    /** Extra charge added when a fee is paid after its due date. */
    LATE_FEE,

    /** Penalty such as a damaged book or a lost ID card. */
    FINE,

    /** Anything the categories above do not cover. */
    OTHER;

    /**
     * Reads a value the way a person types it: spaces around it are dropped and small letters
     * are fine, so "tuition" means TUITION. Used for a body (Jackson) and for a query parameter
     * (EnumQueryParamConfig), so a wrong value is refused with the same sentence on both.
     */
    @JsonCreator
    public static FeeCategory fromValue(String value) {
        String candidate = value == null ? "" : value.trim().toUpperCase(Locale.ENGLISH);
        try {
            return valueOf(candidate);
        } catch (IllegalArgumentException e) {
            throw new IllegalArgumentException("'" + value + "' is not a fee category. Use "
                    + Arrays.stream(values()).map(Enum::name).collect(Collectors.joining(", ")) + ".");
        }
    }
}
