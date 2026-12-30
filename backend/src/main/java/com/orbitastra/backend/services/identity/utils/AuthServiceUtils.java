package com.orbitastra.backend.services.identity.utils;

import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.Comparator;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import com.orbitastra.backend.common.error.exception.ApiException;
import com.orbitastra.backend.common.text.PhoneNumbers;
import com.orbitastra.backend.dto.identity.auth.response.MeResponse;
import com.orbitastra.backend.dto.identity.auth.response.MembershipResponse;
import com.orbitastra.backend.models.core.School;
import com.orbitastra.backend.models.identity.OneTimeCode;
import com.orbitastra.backend.models.identity.SchoolMembership;
import com.orbitastra.backend.models.identity.UserAccount;

import jakarta.annotation.PostConstruct;
import lombok.extern.slf4j.Slf4j;

/**
 * The checks and small jobs {@link com.orbitastra.backend.services.identity.AuthService} needs.
 *
 * <p>Only checks and small jobs. Nothing here reads or writes the database: AuthService does that.
 * A method here never calls another method here.
 */
@Slf4j
@Component
public class AuthServiceUtils {

    private static final String UNSAFE_DEFAULT_SECRET = "orbit-sphere-local-development-code-secret-change-me";

    private static final int SHORTEST_PASSWORD = 8;

    // BCrypt only reads the first 72 bytes of a password, so a longer one is refused rather than
    // quietly cut short.
    private static final int LONGEST_PASSWORD_BYTES = 72;

    private static final Duration WAIT_BETWEEN_CODES = Duration.ofMinutes(1);
    private static final Duration COUNT_CODES_FOR = Duration.ofHours(1);
    private static final int MOST_CODES_IN_THAT_TIME = 5;
    private static final int MOST_WRONG_TRIES = 5;

    // SecureRandom, not Random. What Random gives next can be worked out from what it gave before.
    private static final SecureRandom RANDOM = new SecureRandom();

    // The server's secret for hashing the 6-digit codes.
    @Value("${app.auth.code-secret:" + UNSAFE_DEFAULT_SECRET + "}")
    private String codeSecret;

    @PostConstruct
    void warnAboutTheDefaultSecret() {
        if (UNSAFE_DEFAULT_SECRET.equals(codeSecret)) {
            log.warn("6-digit codes are being stored with the built-in development secret. "
                    + "Set app.auth.code-secret in production.");
        }
    }

    /**
     * Turns a typed phone number into the one form we save, such as "+919876543210".
     *
     * <p>A plain 10-digit number is read as Indian, because that is how people here type it. Any
     * other country has to be given with its "+" code, so we never guess one. Blank gives null.
     *
     * Used by:
     * - acceptInvite()
     * - inviteStaff()
     * - resetPassword()
     * - signIn()
     */
    public String normalisePhone(String typed) {
        if (typed == null || typed.isBlank()) {
            return null;
        }

        String number = typed.replaceAll("[\\s\\u00A0()\\-.]", "");

        if (number.matches("0?[6-9][0-9]{9}")) {
            return "+91" + number.substring(number.length() - 10);
        }
        if (number.matches("91[6-9][0-9]{9}")) {
            return "+" + number;
        }
        // An Indian number is always 10 digits starting 6 to 9 after +91, so a wrong one is caught.
        boolean indian = number.startsWith("+91");
        if (indian ? number.matches("\\+91[6-9][0-9]{9}") : number.matches("\\+[1-9][0-9]{7,14}")) {
            return number;
        }

        throw ApiException.badRequest("PHONE_NUMBER_INVALID",
                "That does not look like a mobile number. Send 10 digits, such as 9876543210, or the "
                        + "full number with its country code, such as +447911123456.");
    }

    /**
     * Refuses a password that is too short, too long, or the same as the person's email or phone.
     *
     * <p>The message never repeats the password.
     *
     * Used by:
     * - acceptInvite()
     * - addPlatformUser()
     * - changePassword()
     * - reinvitePlatformUser()
     * - resetPassword()
     * - signUp()
     */
    public void checkPassword(String password, String normalizedEmail, String normalizedPhone) {
        if (password.length() < SHORTEST_PASSWORD) {
            throw ApiException.badRequest("PASSWORD_TOO_WEAK",
                    "The password needs at least " + SHORTEST_PASSWORD + " characters.");
        }
        if (password.getBytes(StandardCharsets.UTF_8).length > LONGEST_PASSWORD_BYTES) {
            throw ApiException.badRequest("PASSWORD_TOO_LONG",
                    "The password is too long. Use at most " + LONGEST_PASSWORD_BYTES
                            + " characters, or fewer if it has emoji or letters outside English.");
        }

        boolean sameAsEmail = password.trim().equalsIgnoreCase(normalizedEmail);
        // "9876543210" and "+919876543210" are the same phone, so the ending is what is compared.
        boolean sameAsPhone = normalizedPhone != null
                && password.trim().matches("\\+?[0-9]{8,15}")
                && normalizedPhone.endsWith(password.trim().replaceFirst("^(\\+|0)", ""));
        if (sameAsEmail || sameAsPhone) {
            throw ApiException.badRequest("PASSWORD_TOO_WEAK",
                    "The password cannot be your email or phone number. Those are the first things "
                            + "somebody would try.");
        }
    }

    /**
     * Refuses a new code when one was made less than a minute ago, or five were made in the last hour.
     *
     * <p>Every new code gives five more guesses, so without this a code could be guessed in the end.
     * It also stops somebody filling another person's inbox.
     *
     * Used by:
     * - inviteStaff()
     * - reinvitePlatformUser()
     * - resendCode()
     * - signUp()
     */
    public void checkCodeNotAskedTooOften(OneTimeCode waiting, Instant now) {
        Instant nextAllowed = waiting.getLastRequestedAt().plus(WAIT_BETWEEN_CODES);
        if (now.isBefore(nextAllowed)) {
            long seconds = Math.max(1, Duration.between(now, nextAllowed).toSeconds());
            throw ApiException.tooManyRequests("CODE_REQUESTED_TOO_OFTEN",
                    "We made a code for this email less than a minute ago. Check your inbox and spam "
                            + "folder, or try again in " + seconds + " second(s).");
        }

        Instant countEnds = waiting.getRequestCountStartedAt().plus(COUNT_CODES_FOR);
        if (now.isBefore(countEnds) && waiting.getRequestCount() >= MOST_CODES_IN_THAT_TIME) {
            long minutes = Math.max(1, Duration.between(now, countEnds).toMinutes());
            throw ApiException.tooManyRequests("CODE_REQUESTED_TOO_OFTEN",
                    "We have made " + MOST_CODES_IN_THAT_TIME + " codes for this email in the last "
                            + "hour. Try again in " + minutes + " minute(s).");
        }
    }

    /**
     * Puts a new code on a row: new hash, new end time, wrong tries back to zero, and one more on the
     * hourly count. The caller saves the row.
     *
     * Used by:
     * - addPlatformUser()
     * - inviteStaff()
     * - reinvitePlatformUser()
     * - resendCode()
     * - signUp()
     */
    public void putNewCodeOn(OneTimeCode row, String code, Duration worksFor, Instant now) {
        boolean newCount = row.getRequestCountStartedAt() == null
                || !now.isBefore(row.getRequestCountStartedAt().plus(COUNT_CODES_FOR));

        row.setCodeHash(hmac(code));
        row.setExpiresAt(now.plus(worksFor));
        row.setWrongTries(0);
        row.setLastRequestedAt(now);
        row.setRequestCount(newCount ? 1 : row.getRequestCount() + 1);
        if (newCount) {
            row.setRequestCountStartedAt(now);
        }
    }

    /**
     * Makes a new 6-digit code, such as "048213". Zeros at the front are kept.
     *
     * Used by:
     * - addPlatformUser()
     * - inviteStaff()
     * - reinvitePlatformUser()
     * - resendCode()
     * - signUp()
     */
    public String newCode() {
        return String.format("%06d", RANDOM.nextInt(1_000_000));
    }

    /**
     * Whether a waiting code can still be tried: not past its end time, and under five wrong tries.
     *
     * Used by:
     * - acceptInvite()
     * - resetPassword()
     * - verifyEmail()
     */
    public boolean codeStillUsable(OneTimeCode row, Instant now) {
        return now.isBefore(row.getExpiresAt()) && row.getWrongTries() < MOST_WRONG_TRIES;
    }

    /**
     * Whether the typed code is the one we made.
     *
     * <p>It hashes what was typed and compares the two hashes. {@code MessageDigest.isEqual} takes the
     * same time whether the first character or the last one is wrong, so the time taken gives
     * nothing away.
     *
     * Used by:
     * - acceptInvite()
     * - resetPassword()
     * - verifyEmail()
     */
    public boolean codeMatches(OneTimeCode row, String typed) {
        byte[] expected = row.getCodeHash().getBytes(StandardCharsets.UTF_8);
        byte[] given = hmac(typed.trim()).getBytes(StandardCharsets.UTF_8);
        return MessageDigest.isEqual(expected, given);
    }

    /**
     * Makes a new refresh token: 32 random bytes as text. This goes in the cookie; only its hash
     * is saved.
     *
     * Used by:
     * - acceptInvite()
     * - refresh()
     * - resetPassword()
     * - signIn()
     * - verifyEmail()
     */
    public String newRefreshToken() {
        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    /**
     * The hash of a refresh token, as saved on AuthSession: "sha256:" and 64 letters and digits.
     *
     * <p>A plain SHA-256 is enough here, unlike the 6-digit codes: a token is 32 random bytes, so
     * nobody can try them all.
     *
     * Used by:
     * - acceptInvite()
     * - refresh()
     * - resetPassword()
     * - signIn()
     * - signOut()
     * - verifyEmail()
     */
    public String hashRefreshToken(String token) {
        try {
            byte[] hash = MessageDigest.getInstance("SHA-256")
                    .digest(token.getBytes(StandardCharsets.UTF_8));
            return "sha256:" + HexFormat.of().formatHex(hash);
        } catch (GeneralSecurityException notPossible) {
            // Every Java has SHA-256, so this cannot happen on a working server.
            throw new IllegalStateException("Could not hash the token", notPossible);
        }
    }

    /**
     * Builds "who am I" from what the service has read: the account, its memberships, their schools,
     * and which membership is open in this session.
     *
     * <p>The schools are listed by name. One whose school cannot be found (it was deleted) is still
     * listed, with no name, rather than hidden.
     *
     * @param schoolsById the schools of those memberships, keyed by id
     * @param openMembershipDocsId the membership open in this session, or null
     *
     * Used by:
     * - acceptInvite()
     * - me()
     * - setupSchool()
     * - signIn()
     * - verifyEmail()
     */
    public MeResponse buildMe(UserAccount account, List<SchoolMembership> memberships,
            Map<String, School> schoolsById, String openMembershipDocsId) {

        List<MembershipResponse> rows = memberships.stream()
                .map(one -> {
                    School school = schoolsById.get(one.getSchoolId());
                    return new MembershipResponse(one.getId(), one.getSchoolId(),
                            school == null ? null : school.getSchoolName(),
                            school == null ? null : school.getSubdomain(),
                            one.getPersonType(), one.getPersonDocsId(),
                            List.copyOf(one.getRoleKeys()), one.getStatus(),
                            Boolean.TRUE.equals(one.getAccountOwner()));
                })
                .sorted(Comparator.comparing(MembershipResponse::schoolName,
                        Comparator.nullsLast(String.CASE_INSENSITIVE_ORDER)))
                .toList();

        MembershipResponse current = rows.stream()
                .filter(one -> one.schoolMembershipDocsId().equals(openMembershipDocsId))
                .findFirst()
                .orElse(null);

        return new MeResponse(account.getId(), account.getFullName(), account.getNormalizedEmail(),
                PhoneNumbers.countryCodeOf(account.getNormalizedPhone()),
                PhoneNumbers.nationalNumberOf(account.getNormalizedPhone()), account.getStatus(), current, rows, rows.isEmpty(),
                account.getMustChangePassword(), Boolean.TRUE.equals(account.getPlatformUser()));
    }

    /** HMAC-SHA256 of the code with the server's secret. OneTimeCode says why a plain hash is not enough. */
    private String hmac(String code) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(codeSecret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            return HexFormat.of().formatHex(mac.doFinal(code.getBytes(StandardCharsets.UTF_8)));
        } catch (GeneralSecurityException notPossible) {
            // Every Java has HmacSHA256, so this cannot happen on a working server.
            throw new IllegalStateException("Could not hash the code", notPossible);
        }
    }
}
