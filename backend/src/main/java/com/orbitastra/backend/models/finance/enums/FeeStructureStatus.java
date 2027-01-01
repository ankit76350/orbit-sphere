package com.orbitastra.backend.models.finance.enums;

import java.util.Arrays;
import java.util.Locale;
import java.util.stream.Collectors;

import com.fasterxml.jackson.annotation.JsonCreator;

/**
 * Publication state of one version of a FeeStructure.
 *
 * <p>Only an ACTIVE version may be used to create invoices. Changing the
 * amounts of a version that has already produced invoices is not allowed; the
 * school creates a new version instead, and the old one becomes SUPERSEDED.
 */
public enum FeeStructureStatus {
    /** Still being prepared and cannot be used yet. */
    DRAFT,

    /** Sent for approval and waiting for a decision. */
    PENDING_APPROVAL,

    /** Approved and in use for creating invoices. */
    ACTIVE,

    /** Replaced by a newer version of the same structure. */
    SUPERSEDED,

    /** No longer offered and kept only for old invoices. */
    RETIRED;

    /**
     * Reads a status as a person types it: spaces around it dropped, any case. So "draft" in a
     * query or a body is DRAFT. Anything else is refused with a message that lists the five.
     */
    @JsonCreator
    public static FeeStructureStatus fromValue(String value) {
        String candidate = value == null ? "" : value.trim().toUpperCase(Locale.ENGLISH);
        try {
            return valueOf(candidate);
        } catch (IllegalArgumentException e) {
            throw new IllegalArgumentException("'" + value + "' is not a fee structure status. Use "
                    + Arrays.stream(values()).map(Enum::name).collect(Collectors.joining(", ")) + ".");
        }
    }
}
