package com.orbitastra.backend.common.text;

import java.util.Set;

import com.orbitastra.backend.common.error.exception.ApiException;

/**
 * A phone number arrives in two parts, a dial code and the number, and is stored as one.
 *
 * <p><b>Two parts in, one value stored.</b> A form asks for "+91" and "9876501234" separately, and
 * the database keeps "+919876501234", the international (E.164) form. Unique indexes, sign-in by
 * phone and every existing row keep working, and a response can still give the two parts back
 * with {@link #countryCodeOf} and {@link #nationalNumberOf}.
 *
 * <p><b>In {@code common} because every module takes phone numbers</b>: identity, school, staff,
 * guardian, student, inquiry and admission. One set of rules means one number is checked the same
 * way everywhere.
 *
 * <p>{@link PhoneMatch} is a different question: whether two numbers someone typed are the same.
 */
public final class PhoneNumbers {

    /**
     * Every country calling code, without the "+". No code is the start of another (that is how
     * the system was designed), so a stored number splits back into its two parts unambiguously.
     */
    private static final Set<String> DIAL_CODES = Set.of(
            "1", "7",
            "20", "27", "30", "31", "32", "33", "34", "36", "39", "40", "41", "43", "44", "45", "46",
            "47", "48", "49", "51", "52", "53", "54", "55", "56", "57", "58", "60", "61", "62", "63",
            "64", "65", "66", "81", "82", "84", "86", "90", "91", "92", "93", "94", "95", "98",
            "211", "212", "213", "216", "218", "220", "221", "222", "223", "224", "225", "226", "227",
            "228", "229", "230", "231", "232", "233", "234", "235", "236", "237", "238", "239", "240",
            "241", "242", "243", "244", "245", "246", "247", "248", "249", "250", "251", "252", "253",
            "254", "255", "256", "257", "258", "260", "261", "262", "263", "264", "265", "266", "267",
            "268", "269", "290", "291", "297", "298", "299",
            "350", "351", "352", "353", "354", "355", "356", "357", "358", "359", "370", "371", "372",
            "373", "374", "375", "376", "377", "378", "380", "381", "382", "383", "385", "386", "387",
            "389", "420", "421", "423",
            "500", "501", "502", "503", "504", "505", "506", "507", "508", "509", "590", "591", "592",
            "593", "594", "595", "596", "597", "598", "599",
            "670", "672", "673", "674", "675", "676", "677", "678", "679", "680", "681", "682", "683",
            "685", "686", "687", "688", "689", "690", "691", "692",
            "850", "852", "853", "855", "856", "880", "886",
            "960", "961", "962", "963", "964", "965", "966", "967", "968", "970", "971", "972", "973",
            "974", "975", "976", "977", "992", "993", "994", "995", "996", "998");

    // An international number is at most 15 digits, dial code included.
    private static final int MOST_DIGITS = 15;
    private static final int FEWEST_NATIONAL_DIGITS = 4;

    private PhoneNumbers() {
    }

    /**
     * Joins a dial code and a number into the stored form. Example: "+91" and "98765 01234" give
     * "+919876501234".
     *
     * <p>No number means no phone, and the dial code is then not needed. A number without a dial
     * code is refused: "9876501234" could be from any country.
     *
     * <p>Spaces, hyphens, dots and brackets in the number are dropped, and so is a leading 0 (how a
     * number is dialled inside its own country). An Indian number must be 10 digits starting 6 to 9.
     *
     * @return the joined number, or null when no number was given
     */
    public static String join(String countryCode, String number) {
        if (number == null || number.isBlank()) {
            return null;
        }

        String code = countryCode == null ? "" : countryCode.trim();
        if (code.isEmpty()) {
            throw ApiException.badRequest("PHONE_COUNTRY_CODE_REQUIRED",
                    "A phone number needs its country code, such as +91 for India. Send it as "
                            + "phoneCountryCode.");
        }
        String codeDigits = code.startsWith("+") ? code.substring(1) : code;
        if (!DIAL_CODES.contains(codeDigits)) {
            throw ApiException.badRequest("PHONE_COUNTRY_CODE_INVALID",
                    "'" + code + "' is not a country code. Send it with its +, such as +91 for "
                            + "India or +44 for the UK.");
        }

        String digits = number.replaceAll("[\\s\\u00A0()\\-.]", "");
        if (!digits.matches("[0-9]+")) {
            throw ApiException.badRequest("PHONE_NUMBER_INVALID",
                    "A phone number is digits only, such as 9876501234. Put the country code in "
                            + "phoneCountryCode, not in the number.");
        }
        digits = digits.replaceFirst("^0+", "");

        boolean valid = codeDigits.equals("91")
                ? digits.matches("[6-9][0-9]{9}")
                : digits.length() >= FEWEST_NATIONAL_DIGITS
                        && codeDigits.length() + digits.length() <= MOST_DIGITS;
        if (!valid) {
            throw ApiException.badRequest("PHONE_NUMBER_INVALID",
                    codeDigits.equals("91")
                            ? "An Indian mobile number is 10 digits starting with 6, 7, 8 or 9, "
                                    + "such as 9876501234."
                            : "That does not look like a phone number for +" + codeDigits + ".");
        }

        return "+" + codeDigits + digits;
    }

    /** The dial code of a stored number, such as "+91", or null when there is none. */
    public static String countryCodeOf(String stored) {
        String code = splitAt(stored);
        return code == null ? null : "+" + code;
    }

    /** A stored number without its dial code, such as "9876501234", or null when there is none. */
    public static String nationalNumberOf(String stored) {
        String code = splitAt(stored);
        if (code == null) {
            return stored;
        }
        return stored.substring(code.length() + 1);
    }

    /** The dial code's digits, found by trying 1, 2 and 3 digits. Null if not a stored number. */
    private static String splitAt(String stored) {
        if (stored == null || !stored.startsWith("+")) {
            return null;
        }
        for (int length = 1; length <= 3 && length < stored.length(); length++) {
            String code = stored.substring(1, 1 + length);
            if (DIAL_CODES.contains(code)) {
                return code;
            }
        }
        return null;
    }
}
