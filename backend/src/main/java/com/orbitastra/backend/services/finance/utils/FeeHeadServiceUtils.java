package com.orbitastra.backend.services.finance.utils;

import java.math.BigDecimal;
import java.math.RoundingMode;

import org.springframework.stereotype.Component;

import com.orbitastra.backend.common.error.exception.ApiException;

/**
 * The small jobs {@link com.orbitastra.backend.services.finance.FeeHeadService} does around its
 * database calls. A method here never calls another method here.
 */
@Component
public class FeeHeadServiceUtils {

    /**
     * Tidies a head code the school typed: spaces around it are dropped and it is put in capitals,
     * so "tuition" and "TUITION" are one code. Only letters, digits and underscores are allowed,
     * because the code is printed on bills and typed into filters.
     *
     * @throws ApiException 400 FEE_HEAD_CODE_INVALID when anything else is in it
     *
     * Used by:
     * - createFeeHead()
     * - updateFeeHead()
     */
    public String tidyHeadCode(String typed) {
        String code = typed.trim().toUpperCase();
        if (!code.matches("[A-Z0-9_]+")) {
            throw ApiException.badRequest("FEE_HEAD_CODE_INVALID",
                    "'" + typed + "' cannot be a fee head code. Use only letters, digits and underscores, "
                            + "such as TUITION or LIBRARY_LATE_FINE.");
        }
        return code;
    }

    /**
     * Keeps an amount to exactly two decimal places, so 2500 is stored as 2500.00 and 2500.5 as
     * 2500.50. The request already refuses more than two places, so nothing is ever rounded away.
     * Null stays null.
     *
     * Used by:
     * - createFeeHead()
     * - updateFeeHead()
     */
    public BigDecimal twoPlaces(BigDecimal amount) {
        if (amount == null) {
            return null;
        }
        return amount.setScale(2, RoundingMode.HALF_UP);
    }
}
