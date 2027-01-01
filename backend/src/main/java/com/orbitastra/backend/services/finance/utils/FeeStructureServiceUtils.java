package com.orbitastra.backend.services.finance.utils;

import java.math.BigDecimal;
import java.math.RoundingMode;

import org.springframework.stereotype.Component;

import com.orbitastra.backend.common.error.exception.ApiException;
import com.orbitastra.backend.models.finance.enums.FeeFrequency;

/**
 * The small jobs {@link com.orbitastra.backend.services.finance.FeeStructureService} does around
 * its database calls. A method here never calls another method here.
 */
@Component
public class FeeStructureServiceUtils {

    /**
     * Tidies a structure code the school typed: spaces around it are dropped and it is put in
     * capitals, so "primary_day" and "PRIMARY_DAY" are one code. Only letters, digits and
     * underscores are allowed, because the code is printed on bills and typed into filters.
     *
     * @throws ApiException 400 FEE_STRUCTURE_CODE_INVALID when anything else is in it
     *
     * Used by:
     * - createFeeStructure()
     */
    public String tidyStructureCode(String typed) {
        String code = typed.trim().toUpperCase();
        if (!code.matches("[A-Z0-9_]+")) {
            throw ApiException.badRequest("FEE_STRUCTURE_CODE_INVALID",
                    "'" + typed.trim() + "' cannot be a fee structure code. Use only letters, digits and "
                            + "underscores, such as PRIMARY_DAY or CLASS_5_HOSTEL.");
        }
        return code;
    }

    /**
     * How many times a year a charge with this frequency comes round, so a line's amount can be
     * added up for the year: monthly is 12, quarterly is 4, one-time and annual are 1.
     *
     * <p>A charge made only when asked for (ON_DEMAND) has no place on a year's plan, since nobody
     * can say how many times it will happen. The line must say a real frequency, or the head must.
     *
     * @throws ApiException 400 LINE_FREQUENCY_ON_DEMAND for ON_DEMAND
     *
     * Used by:
     * - createFeeStructure()
     */
    public int timesAYear(FeeFrequency frequency, int lineNo) {
        return switch (frequency) {
            case MONTHLY -> 12;
            case BI_MONTHLY -> 6;
            case QUARTERLY -> 4;
            case HALF_YEARLY -> 2;
            case ANNUAL, ONE_TIME -> 1;
            case ON_DEMAND -> throw ApiException.badRequest("LINE_FREQUENCY_ON_DEMAND",
                    "Line " + lineNo + " is charged only when asked for (ON_DEMAND), so it cannot be planned "
                            + "for the year. Give the line a frequency such as MONTHLY or ONE_TIME, or leave "
                            + "this head for one-off bills (#13).");
        };
    }

    /**
     * Keeps an amount to exactly two decimal places, so 2500 is stored as 2500.00 and 2500.5 as
     * 2500.50. The request already refuses more than two places, so nothing is ever rounded away.
     * Null stays null. The same small job as in FeeHeadServiceUtils; a utils class never calls
     * another, so each keeps its own copy.
     *
     * Used by:
     * - createFeeStructure()
     */
    public BigDecimal twoPlaces(BigDecimal amount) {
        if (amount == null) {
            return null;
        }
        return amount.setScale(2, RoundingMode.HALF_UP);
    }
}
