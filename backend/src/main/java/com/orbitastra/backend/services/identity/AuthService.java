package com.orbitastra.backend.services.identity;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.function.Function;
import java.util.stream.Collectors;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.orbitastra.backend.common.current.IdTokenCookie;
import com.orbitastra.backend.common.error.exception.ApiException;
import com.orbitastra.backend.common.mail.EmailSender;
import com.orbitastra.backend.common.text.PhoneNumbers;
import com.orbitastra.backend.common.text.TextHelper;
import com.orbitastra.backend.common.current.CurrentSchoolResolver;
import com.orbitastra.backend.common.current.CurrentUserResolver;
import com.orbitastra.backend.dto.core.platform.request.SchoolCreateRequest;
import com.orbitastra.backend.dto.identity.auth.request.AcceptInviteRequest;
import com.orbitastra.backend.dto.identity.auth.request.ChangePasswordRequest;
import com.orbitastra.backend.dto.identity.auth.request.ForgotPasswordRequest;
import com.orbitastra.backend.dto.identity.auth.request.ResendCodeRequest;
import com.orbitastra.backend.dto.identity.auth.request.ResetPasswordRequest;
import com.orbitastra.backend.dto.identity.auth.request.SchoolSetupRequest;
import com.orbitastra.backend.dto.identity.auth.request.SignInRequest;
import com.orbitastra.backend.dto.plans.subscription.request.SubscriptionCreateRequest;
import com.orbitastra.backend.dto.identity.auth.request.SignUpRequest;
import com.orbitastra.backend.dto.identity.auth.request.VerifyEmailRequest;
import com.orbitastra.backend.dto.identity.auth.response.MeResponse;
import com.orbitastra.backend.dto.identity.auth.response.ResendCodeResponse;
import com.orbitastra.backend.dto.identity.auth.response.SignUpResponse;
import com.orbitastra.backend.models.core.School;
import com.orbitastra.backend.models.identity.AuthSession;
import com.orbitastra.backend.models.institution.enums.NumberSequenceType;
import com.orbitastra.backend.models.people.staff.Staff;
import com.orbitastra.backend.models.plans.PlanDefinition;
import com.orbitastra.backend.models.plans.enums.BillingCycle;
import com.orbitastra.backend.models.plans.enums.PlanStatus;
import com.orbitastra.backend.models.identity.OneTimeCode;
import com.orbitastra.backend.models.identity.SchoolMembership;
import com.orbitastra.backend.models.identity.UserAccount;
import com.orbitastra.backend.models.identity.enums.MembershipStatus;
import com.orbitastra.backend.models.identity.enums.OneTimeCodePurpose;
import com.orbitastra.backend.models.identity.enums.PersonType;
import com.orbitastra.backend.models.identity.enums.SessionEndReason;
import com.orbitastra.backend.models.identity.enums.UserAccountStatus;
import com.orbitastra.backend.repositories.core.school.SchoolRepository;
import com.orbitastra.backend.repositories.identity.authsession.AuthSessionRepository;
import com.orbitastra.backend.repositories.identity.onetimecode.OneTimeCodeRepository;
import com.orbitastra.backend.repositories.identity.schoolmembership.SchoolMembershipRepository;
import com.orbitastra.backend.repositories.identity.useraccount.UserAccountRepository;
import com.orbitastra.backend.repositories.people.staff.StaffRepository;
import com.orbitastra.backend.repositories.plans.plandefinition.PlanDefinitionRepository;
import com.orbitastra.backend.services.core.SchoolPlatformService;
import com.orbitastra.backend.services.institution.NumberSequenceService;
import com.orbitastra.backend.services.plans.PlatformSubscriptionService;
import com.orbitastra.backend.services.identity.utils.AuthServiceUtils;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

/**
 * Sign up, sign in and everything around a person's login. The plan is in
 * {@code controllers/identity/README.md}.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class AuthService {

    // What the idtoken calls the signed-in account and this session. #2 writes them, #5 reads them.
    public static final String ACCOUNT_CLAIM = "accountDocsId";
    public static final String SESSION_CLAIM = "sessionDocsId";

    // Short, so a code that leaks from an inbox is soon useless.
    // Also used by PlatformAuthService#addPlatformUser.
    public static final Duration EMAIL_CODE_WORKS_FOR = Duration.ofMinutes(5);
    private static final Duration RESET_CODE_WORKS_FOR = Duration.ofMinutes(15);

    // The idtoken is short, so a stolen copy stops working soon. The refresh token keeps them signed in.
    private static final Duration ID_TOKEN_LASTS = Duration.ofMinutes(15);
    private static final Duration SIGN_IN_LASTS = Duration.ofDays(30);

    // A browser sends any text it likes as its name, so only this much is kept.
    // Five wrong passwords in a row shut sign-in for 15 minutes, so a password cannot be guessed.
    private static final int MOST_WRONG_PASSWORDS = 5;
    private static final int LONGEST_USER_AGENT = 500;

    private static final Duration LOCKED_FOR = Duration.ofMinutes(15);

    // One computer may make at most this many new accounts, so nobody can use up the day's free
    // emails by signing up with hundreds of addresses. A school owner signs up once; staff join by
    // invite, which does not count.
    private static final int MOST_SIGN_UPS_IN_AN_HOUR = 5;
    private static final int MOST_SIGN_UPS_IN_A_DAY = 20;

    private static final String WRONG_LOGIN_MESSAGE =
            "That email or phone and password do not match an account.";

    private final UserAccountRepository accounts;
    private final OneTimeCodeRepository codes;
    private final AuthServiceUtils utils;
    private final EmailSender emails;
    private final AuthSessionRepository sessions;
    private final IdTokenCookie idTokens;
    private final SchoolMembershipRepository memberships;
    private final SchoolRepository schools;
    private final PlanDefinitionRepository plans;
    private final StaffRepository staff;
    private final SchoolPlatformService schoolPlatform;
    private final PlatformSubscriptionService subscriptions;
    private final NumberSequenceService numberSequences;

    // The plan a new school tries, and for how long. Empty means #8 refuses with TRIAL_PLAN_NOT_SET.
    @Value("${app.signup.trial-plan-code:}")
    private String trialPlanCode;

    @Value("${app.signup.trial-days:30}")
    private int trialDays;

    // Slow on purpose: it makes guessing passwords from a stolen database take very long.
    private final BCryptPasswordEncoder passwords = new BCryptPasswordEncoder();

    // Checked when nobody has that login, so a wrong email takes as long as a wrong password and
    // the time taken does not tell anybody which logins exist.
    private final String noAccountHash = passwords.encode("no-account-has-this-password");

    /**
     * Endpoint #1 — a school owner makes their own login.
     *
     * <p>The account starts PENDING_VERIFICATION, with no school, and a 6-digit code is emailed.
     *
     * <p><b>Signing up again before entering the code is allowed.</b> Nobody has proved that the email
     * is theirs yet, so the name, phone and password are replaced and a new code is sent. Otherwise
     * anybody could type somebody else's email and block them from ever signing up.
     *
     * <p>{@code @Transactional}: if one save fails, all of them are undone. The email is sent last, so
     * a failed save stops the method before any email goes out.
     */
    @Transactional
    public SignUpResponse signUp(SignUpRequest request, String ipAddress) {

        //! Step 1 - tidy what was typed, and check it
        log.info("[signUp] Step 1: Checking the email, phone and password");
        String email = TextHelper.lowercaseOrNull(request.emailAddress());
        String phone = PhoneNumbers.join(request.phoneCountryCode(), request.phoneNumber());
        utils.checkPassword(request.password(), email, phone);

        //! Step 2 - the email must not belong to a finished account
        log.info("[signUp] Step 2: Making sure the email and phone are not already used");
        // TODO: read user account
        UserAccount unfinished = accounts.findByNormalizedEmail(email).orElse(null);
        //! A school invited this email (#12) and the invite is waiting. The person joins with the
        //! code from that email, which makes the login, so signing up over it is refused.
        if (unfinished != null && unfinished.getStatus() == UserAccountStatus.INVITED) {
            throw ApiException.conflict("LOGIN_TAKEN",
                    "A school has invited this email. Use 'Accept invite' with the code from the invite "
                            + "email, and choose your password there.");
        }
        if (unfinished != null && unfinished.getStatus() != UserAccountStatus.PENDING_VERIFICATION) {
            throw ApiException.conflict("LOGIN_TAKEN",
                    "There is already an account with this email. Sign in, or use 'Forgot password'.");
        }
        //! A platform user added by an admin (#19) is waiting for its code. Signing up over it would
        //! change the password the admin emailed, so it is refused.
        if (unfinished != null && Boolean.TRUE.equals(unfinished.getPlatformUser())) {
            throw ApiException.conflict("LOGIN_TAKEN",
                    "This email was added as a platform user. Use the code and password from that "
                            + "email to verify it, or ask for a new code with 'Send a new code'.");
        }

        //! Step 3 - nor the phone. An unfinished sign-up does not get to keep a phone: somebody who
        //! mistyped their email must be able to start again with the same number.
        UserAccount phoneHolder = null;
        if (phone != null) {
            // TODO: read user account
            phoneHolder = accounts.findByNormalizedPhone(phone).orElse(null);
        }
        boolean heldByAnother = phoneHolder != null && (unfinished == null || !phoneHolder.getId().equals(unfinished.getId()));
        if (heldByAnother && phoneHolder.getStatus() != UserAccountStatus.PENDING_VERIFICATION) {
            throw ApiException.conflict("LOGIN_TAKEN",
                    "There is already an account with this phone number. Sign in with it, or sign up "
                            + "without a phone number.");
        }
        UserAccount losesPhone = heldByAnother ? phoneHolder : null;

        //! Step 4 - not too many new accounts from one computer. Trying again with the same email
        //! makes no new account, so it is not counted here; the limit on codes for one email covers it.
        Instant now = Instant.now();
        if (unfinished == null && ipAddress != null) {
            // TODO: read user accounts
            List<Instant> madeToday = accounts.findBySignUpIpAddressAndCreatedAtAfter(ipAddress, now.minus(Duration.ofDays(1)))
                    .stream()
                    .map(UserAccount::getCreatedAt)
                    .filter(Objects::nonNull)
                    .sorted()
                    .toList();
            List<Instant> madeThisHour = madeToday.stream()
                    .filter(made -> made.isAfter(now.minus(Duration.ofHours(1))))
                    .toList();
            if (madeToday.size() >= MOST_SIGN_UPS_IN_A_DAY) {
                //! Rounded up, so "try again in 3 hours" is never too early.
                long hours = Math.max(1, (Duration.between(now, madeToday.get(0).plus(Duration.ofDays(1))).toMinutes() + 59) / 60);
                log.info("[signUp] Step 2: Refused, {} accounts made from one computer today", madeToday.size());
                throw ApiException.tooManyRequests("TOO_MANY_SIGN_UPS",
                        MOST_SIGN_UPS_IN_A_DAY + " accounts have been made from this computer today. Try "
                                + "again in " + hours + " hour(s).");
            }
            if (madeThisHour.size() >= MOST_SIGN_UPS_IN_AN_HOUR) {
                long minutes = Math.max(1, (Duration.between(now, madeThisHour.get(0).plus(Duration.ofHours(1))).toSeconds() + 59) / 60);
                log.info("[signUp] Step 2: Refused, {} accounts made from one computer this hour", madeThisHour.size());
                throw ApiException.tooManyRequests("TOO_MANY_SIGN_UPS",
                        MOST_SIGN_UPS_IN_AN_HOUR + " accounts have been made from this computer in the last "
                                + "hour. Try again in " + minutes + " minute(s).");
            }
        }

        //! Step 5 - not too many codes for one email
        OneTimeCode waiting = null;
        if (unfinished != null) {
            // TODO: read one time code
            waiting = codes.findByUserAccountDocsIdAndPurpose(unfinished.getId(), OneTimeCodePurpose.VERIFY_EMAIL).orElse(null);
        }
        if (waiting != null) {
            utils.checkCodeNotAskedTooOften(waiting, now);
        }

        //! Step 6 - get the account and the code ready
        log.info("[signUp] Step 3: Preparing the account and a 6-digit code");
        UserAccount account = unfinished != null ? unfinished
                : UserAccount.builder().normalizedEmail(email).signUpIpAddress(ipAddress).build();

        account.setFullName(request.fullName().trim());
        account.setNormalizedPhone(phone);
        account.setPasswordHash(passwords.encode(request.password()));
        account.setPasswordChangedAt(now);
        account.setStatus(UserAccountStatus.PENDING_VERIFICATION);

        String code = utils.newCode();
        OneTimeCode codeRow = waiting != null
                ? waiting
                : OneTimeCode.builder().purpose(OneTimeCodePurpose.VERIFY_EMAIL).build();
        utils.putNewCodeOn(codeRow, code, EMAIL_CODE_WORKS_FOR, now);

        //! Step 7 - save them together, so there is never an account without its code
        log.info("[signUp] Step 4: Saving the account and its code");
        if (losesPhone != null) {
            losesPhone.setNormalizedPhone(null);
            // TODO: update user account
            accounts.save(losesPhone);
        }

        // TODO: insert or update user account
        UserAccount saved = accounts.save(account);

        codeRow.setUserAccountDocsId(saved.getId());
        // TODO: insert or update one time code
        codes.save(codeRow);

        //! Step 8 - send the code. Always the LAST thing: an email cannot be taken back.
        log.info("[signUp] Step 5: Sending the code for account {}", account.getId());
        long minutes = EMAIL_CODE_WORKS_FOR.toMinutes();
        
        boolean sent = emails.send(email, "Your Orbit Sphere code", "Your code is " + code + "\n\n"
                        + "Enter it to finish signing up. It works for " + minutes + " minutes.\n\n"
                        + "If you did not sign up, you can ignore this email.");

        String nextStep;
        if (sent) {
            nextStep = "We sent a 6-digit code to " + email + ". It works for " + minutes
                    + " minutes.";
        } else if (emails.isEnabled()) {
            nextStep = "Your account is saved, but we could not send the email. Wait a minute, then "
                    + "ask for a new code.";
        } else {
            nextStep = "Email is switched off on this server, so the 6-digit code is in the server "
                    + "log. It works for " + minutes + " minutes.";
        }

        return new SignUpResponse(account.getId(), account.getStatus(), sent, nextStep);
    }

    /**
     * Endpoint #2 — the emailed code, to finish signing up. The account becomes ACTIVE and the person
     * is signed in, still with no school.
     *
     * <p><b>Every wrong answer gets the same refusal</b>: unknown email, wrong code, old code, wrong
     * password. Saying which part was wrong would help somebody guessing.
     *
     * <p><b>{@code noRollbackFor = ApiException.class}</b>: a wrong guess saves one more wrong try and
     * then refuses. A normal {@code @Transactional} would undo that save when it refuses, and the
     * code could then be guessed for ever.
     *
     * @param userAgent the browser's own name for itself, or null
     * @param ipAddress where the request came from
     */
    @Transactional(noRollbackFor = ApiException.class)
    public SignedIn verifyEmail(VerifyEmailRequest request, String userAgent, String ipAddress) {

        //! Step 1 - find the account, which must still be waiting for its code
        log.info("[verifyEmail] Step 1: Looking up the account and its waiting code");
        String email = TextHelper.lowercaseOrNull(request.emailAddress());
        // TODO: read user account
        UserAccount account = accounts.findByNormalizedEmail(email).orElse(null);
        boolean waitingForCode = account != null && account.getStatus() == UserAccountStatus.PENDING_VERIFICATION;

        //! Step 2 - find its code, which must not be too old or tried too often
        OneTimeCode codeRow = null;
        if (waitingForCode) {
            // TODO: read one time code
            codeRow = codes.findByUserAccountDocsIdAndPurpose(account.getId(), OneTimeCodePurpose.VERIFY_EMAIL).orElse(null);
        }
        Instant now = Instant.now();
        if (codeRow == null || !utils.codeStillUsable(codeRow, now)) {
            throw ApiException.badRequest("CODE_INVALID",
                    "That code and password do not work. The code may be wrong, already used, more "
                            + "than " + EMAIL_CODE_WORKS_FOR.toMinutes() + " minutes old, or tried too "
                            + "many times. To get a new code, use 'Send a new code'.");
        }

        //! Step 3 - the code and the password must both be right. A wrong one counts as a wrong try.
        log.info("[verifyEmail] Step 2: Checking the code and the password for account {}", account.getId());
        
        boolean right = utils.codeMatches(codeRow, request.code()) && passwords.matches(request.password(), account.getPasswordHash());
        
        if (!right) {
            codeRow.setWrongTries(codeRow.getWrongTries() + 1);
            // TODO: update one time code
            codes.save(codeRow);
            throw ApiException.badRequest("CODE_INVALID",
                    "That code and password do not work. The code may be wrong, already used, more "
                            + "than " + EMAIL_CODE_WORKS_FOR.toMinutes() + " minutes old, or tried too "
                            + "many times. To get a new code, use 'Send a new code'.");
        }

        //! Step 4 - the email is proved. Make the account usable.
        log.info("[verifyEmail] Step 3: Email proved, making the account ACTIVE");
        account.setStatus(UserAccountStatus.ACTIVE);
        account.setEmailVerifiedAt(now);
        account.setLastLoginAt(now);
        account.setFailedLoginCount(0);
        account.setLockedUntil(null);
        // TODO: update user account
        accounts.save(account);

        //! Step 5 - a code works once
        // TODO: delete one time code
        codes.delete(codeRow);

        //! Step 6 - sign them in on this device. No school yet, so no schoolId on the session.
        log.info("[verifyEmail] Step 4: Signing account {} in", account.getId());
        String refreshToken = utils.newRefreshToken();
        Instant signInEnds = now.plus(SIGN_IN_LASTS);
        AuthSession session = AuthSession.builder()
                .userAccountDocsId(account.getId())
                .refreshTokenHash(utils.hashRefreshToken(refreshToken))
                .userAgent(userAgent == null || userAgent.length() <= LONGEST_USER_AGENT
                        ? userAgent
                        : userAgent.substring(0, LONGEST_USER_AGENT))
                .ipAddress(ipAddress)
                .authenticatedAt(now)
                .lastSeenAt(now)
                .expiresAt(signInEnds)
                .build();
        // TODO: insert auth session
        AuthSession saved = sessions.save(session);

        //! Step 7 - the signed idtoken. It names the account and this session, and no school.
        Instant idTokenEnds = now.plus(ID_TOKEN_LASTS);
        String idToken = idTokens.sign(
                Map.of(ACCOUNT_CLAIM, account.getId(), SESSION_CLAIM, saved.getId()),
                now, idTokenEnds);

        //! Step 8 - who they are. A new owner belongs to no school yet: invited staff use #13 instead.
        MeResponse me = utils.buildMe(account, List.of(), Map.of(), null);

        return new SignedIn(me, idToken, idTokenEnds, refreshToken, signInEnds);
    }

    /**
     * Endpoint #3 — a new 6-digit code, for sign-up (VERIFY_EMAIL) or a password reset
     * (RESET_PASSWORD). The old code stops working at once.
     *
     * <p><b>The answer says what really happened</b>: a code was sent, there was nothing to send, or
     * (429 CODE_REQUESTED_TOO_OFTEN) it is too soon, with the seconds or minutes to wait.
     *
     * <p>Who gets a code: VERIFY_EMAIL only while the account is PENDING_VERIFICATION, and
     * RESET_PASSWORD only for an ACTIVE account. Same limits as sign-up: one a minute, five an hour.
     */
    @Transactional
    public ResendCodeResponse resendCode(ResendCodeRequest request) {

        //! Step 1 - an invite is sent again by the school, not by the person
        OneTimeCodePurpose purpose = request.purpose();
        if (purpose == OneTimeCodePurpose.INVITE) {
            throw ApiException.badRequest("PURPOSE_NOT_ALLOWED",
                    "An invite code is sent again by the school, not asked for here. Ask the "
                            + "school's admin to invite you again.");
        }

        //! Step 2 - the account, which must be waiting for this kind of code
        log.info("[resendCode] Step 1: Looking up the account for a new {} code", purpose);
        String email = TextHelper.lowercaseOrNull(request.emailAddress());
        // TODO: read user account
        UserAccount account = accounts.findByNormalizedEmail(email).orElse(null);
        boolean waitingForThis = account != null
                && (purpose == OneTimeCodePurpose.VERIFY_EMAIL
                        ? account.getStatus() == UserAccountStatus.PENDING_VERIFICATION
                        : account.getStatus() == UserAccountStatus.ACTIVE);
        if (!waitingForThis) {
            log.info("[resendCode] Step 2: Nothing to send");
            String nextStep = purpose == OneTimeCodePurpose.VERIFY_EMAIL
                    ? "No code was sent: this email is not waiting for a sign-up code. Sign in if you "
                            + "already finished signing up, or sign up first."
                    : "No code was sent: this email does not belong to an active account. If you never "
                            + "finished signing up, sign up again.";
            return new ResendCodeResponse(false, nextStep);
        }

        //! Step 3 - not too soon, and not too many. Refuses with how long to wait.
        Instant now = Instant.now();
        // TODO: read one time code
        OneTimeCode codeRow = codes.findByUserAccountDocsIdAndPurpose(account.getId(), purpose).orElse(null);
        if (codeRow != null) {
            utils.checkCodeNotAskedTooOften(codeRow, now);
        }

        //! Step 4 - a new code on the row. The old one stops working, because only the new hash is kept.
        //! A row deleted by the database after it ran out is made again.
        log.info("[resendCode] Step 3: Making a new code for account {}", account.getId());
        Duration worksFor = purpose == OneTimeCodePurpose.VERIFY_EMAIL ? EMAIL_CODE_WORKS_FOR : RESET_CODE_WORKS_FOR;
        String code = utils.newCode();
        if (codeRow == null) {
            codeRow = OneTimeCode.builder().userAccountDocsId(account.getId()).purpose(purpose).build();
        }
        utils.putNewCodeOn(codeRow, code, worksFor, now);
        // TODO: insert or update one time code
        codes.save(codeRow);

        //! Step 5 - send it. Always the LAST thing: an email cannot be taken back.
        long minutes = worksFor.toMinutes();
        String what = purpose == OneTimeCodePurpose.VERIFY_EMAIL
                ? "Enter it to finish signing up."
                : "Enter it to choose a new password.";
        boolean sent = emails.send(email, "Your new Orbit Sphere code", "Your code is " + code + "\n\n"
                + what + " It works for " + minutes + " minutes. Any code we sent before no longer "
                + "works.\n\nIf you did not ask for this, you can ignore this email.");
        log.info("[resendCode] Step 4: Code for account {} {}", account.getId(), sent ? "emailed" : "not emailed");

        String nextStep;
        if (sent) {
            nextStep = "We sent a new 6-digit code to " + email + ". It works for " + minutes
                    + " minutes. Any code we sent before no longer works.";
        } else if (emails.isEnabled()) {
            nextStep = "A new code was made, but we could not send the email. Wait a minute, then "
                    + "ask again.";
        } else {
            nextStep = "Email is switched off on this server, so the new 6-digit code is in the server "
                    + "log. It works for " + minutes + " minutes. Any code before it no longer works.";
        }
        return new ResendCodeResponse(sent || !emails.isEnabled(), nextStep);
    }

    /**
     * Endpoint #9 — forgot password. Emails a 6-digit code (15 minutes) to an ACTIVE account, to
     * use with reset-password (#10).
     *
     * <p>The same work as asking #3 for a RESET_PASSWORD code, so it runs that, with the same answers:
     * {@code codeSent} true or false with the reason, or 429 CODE_REQUESTED_TOO_OFTEN with how long
     * to wait. Two copies would drift apart.
     */
    @Transactional
    public ResendCodeResponse forgotPassword(ForgotPasswordRequest request) {
        log.info("[forgotPassword] Step 1: Asking for a reset code");
        return resendCode(new ResendCodeRequest(request.emailAddress(), OneTimeCodePurpose.RESET_PASSWORD));
    }

    /**
     * Endpoint #10 — choose a new password with the code from forgot password (#9). Every device
     * is signed out, then this one is signed in, in the school used most recently.
     *
     * <p><b>A wrong code counts as a wrong try</b>, and five wrong tries end the code, like
     * {@link #verifyEmail}. {@code noRollbackFor = ApiException.class} keeps that count when it refuses.
     *
     * <p><b>It also clears a sign-in lock</b>: proving the email is a better check than waiting
     * 15 minutes.
     *
     * @param userAgent the browser's own name for itself, or null
     * @param ipAddress where the request came from
     */
    @Transactional(noRollbackFor = ApiException.class)
    public SignedIn resetPassword(ResetPasswordRequest request, String userAgent, String ipAddress) {

        //! Step 1 - find the account by email, or by phone when there is no @
        log.info("[resetPassword] Step 1: Looking up the account and its reset code");
        String login = request.login().trim();
        // TODO: read user account
        UserAccount account = login.contains("@")
                ? accounts.findByNormalizedEmail(TextHelper.lowercaseOrNull(login)).orElse(null)
                : accounts.findByNormalizedPhone(utils.normalisePhone(login)).orElse(null);

        //! Step 2 - its reset code, which must not be too old or tried too often
        OneTimeCode codeRow = null;
        if (account != null) {
            // TODO: read one time code
            codeRow = codes.findByUserAccountDocsIdAndPurpose(account.getId(), OneTimeCodePurpose.RESET_PASSWORD).orElse(null);
        }
        Instant now = Instant.now();
        if (codeRow == null || !utils.codeStillUsable(codeRow, now)) {
            throw ApiException.badRequest("CODE_INVALID",
                    "That code does not work. It may be wrong, already used, more than "
                            + RESET_CODE_WORKS_FOR.toMinutes() + " minutes old, or tried too many "
                            + "times. Ask for a new one with forgot password.");
        }

        //! Step 3 - the code must be right. A wrong one counts as a wrong try.
        log.info("[resetPassword] Step 2: Checking the code for account {}", account.getId());
        if (!utils.codeMatches(codeRow, request.code())) {
            codeRow.setWrongTries(codeRow.getWrongTries() + 1);
            // TODO: update one time code
            codes.save(codeRow);
            throw ApiException.badRequest("CODE_INVALID",
                    "That code does not work. It may be wrong, already used, more than "
                            + RESET_CODE_WORKS_FOR.toMinutes() + " minutes old, or tried too many "
                            + "times. Ask for a new one with forgot password.");
        }

        //! Step 4 - the code is right. Now it is safe to say why the account cannot be used.
        if (account.getStatus() != UserAccountStatus.ACTIVE) {
            throw ApiException.forbidden("ACCOUNT_NOT_ACTIVE", "This login has been turned off. Contact support.");
        }

        //! Step 5 - the new password follows sign-up's rules. A weak one keeps the code usable.
        utils.checkPassword(request.newPassword(), account.getNormalizedEmail(), account.getNormalizedPhone());

        //! Step 6 - save the new password. passwordChangedAt also ends every idtoken made before it.
        log.info("[resetPassword] Step 3: Saving the new password for account {}", account.getId());
        account.setPasswordHash(passwords.encode(request.newPassword()));
        account.setPasswordChangedAt(now);
        account.setMustChangePassword(false);
        account.setFailedLoginCount(0);
        account.setLockedUntil(null);
        account.setLastLoginAt(now);
        // TODO: update user account
        accounts.save(account);

        //! Step 7 - a code works once
        // TODO: delete one time code
        codes.delete(codeRow);

        //! Step 8 - sign out every device. Whoever knew the old password is out.
        // TODO: read auth sessions
        List<AuthSession> open = sessions.findByUserAccountDocsIdAndActiveTrue(account.getId());
        for (AuthSession one : open) {
            one.setActive(false);
            one.setEndedAt(now);
            one.setEndReason(SessionEndReason.PASSWORD_CHANGED);
        }
        // TODO: update auth sessions
        sessions.saveAll(open);
        log.info("[resetPassword] Step 4: Signed account {} out of {} device(s)", account.getId(), open.size());

        //! Step 9 - open the school they used most recently. Only an ACTIVE membership can be opened.
        // TODO: read school memberships
        List<SchoolMembership> rows = memberships.findByUserAccountDocsId(account.getId());
        SchoolMembership opened = rows.stream()
                .filter(one -> one.getStatus() == MembershipStatus.ACTIVE)
                .max(Comparator.comparing(SchoolMembership::getLastUsedAt,
                        Comparator.nullsFirst(Comparator.naturalOrder())))
                .orElse(null);
        if (opened != null) {
            opened.setLastUsedAt(now);
            // TODO: update school membership
            memberships.save(opened);
        }

        //! Step 10 - sign them in on this device, in that school
        log.info("[resetPassword] Step 5: Signing account {} in, school {}", account.getId(),
                opened == null ? "none" : opened.getSchoolId());
        String refreshToken = utils.newRefreshToken();
        Instant signInEnds = now.plus(SIGN_IN_LASTS);
        AuthSession session = AuthSession.builder()
                .userAccountDocsId(account.getId())
                .schoolId(opened == null ? null : opened.getSchoolId())
                .schoolMembershipDocsId(opened == null ? null : opened.getId())
                .refreshTokenHash(utils.hashRefreshToken(refreshToken))
                .userAgent(userAgent == null || userAgent.length() <= LONGEST_USER_AGENT
                        ? userAgent
                        : userAgent.substring(0, LONGEST_USER_AGENT))
                .ipAddress(ipAddress)
                .authenticatedAt(now)
                .lastSeenAt(now)
                .expiresAt(signInEnds)
                .build();
        // TODO: insert auth session
        AuthSession saved = sessions.save(session);

        //! Step 11 - the signed idtoken, with the school and staff member when a school is open
        Map<String, String> claims = new HashMap<>();
        claims.put(ACCOUNT_CLAIM, account.getId());
        claims.put(SESSION_CLAIM, saved.getId());
        if (opened != null) {
            claims.put(CurrentSchoolResolver.SCHOOL_CLAIM, opened.getSchoolId());
            if (opened.getPersonType() == PersonType.STAFF) {
                claims.put(CurrentUserResolver.STAFF_CLAIM, opened.getPersonDocsId());
            }
        }
        Instant idTokenEnds = now.plus(ID_TOKEN_LASTS);
        String idToken = idTokens.sign(claims, now, idTokenEnds);

        //! Step 12 - who they are, and the names of their schools
        List<String> schoolIds = rows.stream().map(SchoolMembership::getSchoolId).distinct().toList();
        Map<String, School> schoolsById = Map.of();
        if (!schoolIds.isEmpty()) {
            // TODO: read schools
            schoolsById = schools.findAllById(schoolIds).stream()
                    .collect(Collectors.toMap(School::getId, Function.identity()));
        }
        MeResponse me = utils.buildMe(account, rows, schoolsById, opened == null ? null : opened.getId());

        //! Step 13 - tell them by email. Always the LAST thing: an email cannot be taken back.
        if (account.getNormalizedEmail() != null) {
            emails.send(account.getNormalizedEmail(), "Your Orbit Sphere password was changed",
                    "Your password was just changed, and every device was signed out.\n\n"
                            + "If this was not you, reset your password now with forgot password, "
                            + "and contact support.");
        }

        return new SignedIn(me, idToken, idTokenEnds, refreshToken, signInEnds);
    }

    /**
     * Endpoint #11 — change the password while signed in. Every other device is signed out; this
     * one stays signed in.
     *
     * <p><b>This session stays open</b> because its {@code authenticatedAt} moves to now, with
     * {@code passwordChangedAt}: the person has just proved the password again. Every session that
     * started earlier is ended.
     *
     * <p><b>A wrong current password counts towards the sign-in lock</b>, five in a row lock it for
     * 15 minutes, so nobody at an open laptop can keep guessing. {@code noRollbackFor} keeps that count.
     *
     * @param accountDocsId from the idtoken, or null when nobody is signed in
     * @param sessionDocsId from the idtoken, or null when nobody is signed in
     */
    @Transactional(noRollbackFor = ApiException.class)
    public void changePassword(String accountDocsId, String sessionDocsId, ChangePasswordRequest request) {

        //! Step 1 - there has to be a sign-in
        log.info("[changePassword] Step 1: Checking the sign-in for account {}", accountDocsId);
        if (accountDocsId == null || sessionDocsId == null) {
            throw ApiException.unauthorized("NOT_SIGNED_IN",
                    "Nobody is signed in on this browser. Sign in first.");
        }

        //! Step 2 - the session must still be open, belong to this account, and have started after
        //! the last password change. The same check as #5.
        // TODO: read auth session
        AuthSession session = sessions.findById(sessionDocsId).orElse(null);
        Instant now = Instant.now();
        boolean sessionOpen = session != null
                && accountDocsId.equals(session.getUserAccountDocsId())
                && Boolean.TRUE.equals(session.getActive())
                && now.isBefore(session.getExpiresAt());

        // TODO: read user account
        UserAccount account = sessionOpen ? accounts.findById(accountDocsId).orElse(null) : null;
        boolean startedBeforePasswordChange = account != null
                && account.getPasswordChangedAt() != null
                && session.getAuthenticatedAt().isBefore(account.getPasswordChangedAt());
        if (account == null || startedBeforePasswordChange) {
            throw ApiException.unauthorized("NOT_SIGNED_IN",
                    "This sign-in has ended: you signed out, it ran out, or the password was "
                            + "changed. Sign in again.");
        }
        if (account.getStatus() != UserAccountStatus.ACTIVE) {
            throw ApiException.forbidden("ACCOUNT_NOT_ACTIVE",
                    "This login has been turned off. Contact support.");
        }

        //! Step 3 - locked after too many wrong passwords. Checked before the password.
        if (account.getLockedUntil() != null && now.isBefore(account.getLockedUntil())) {
            long minutesLeft = Duration.between(now, account.getLockedUntil()).toMinutes() + 1;
            throw ApiException.conflict("ACCOUNT_LOCKED",
                    "Too many wrong passwords. Try again in " + minutesLeft + " minute"
                            + (minutesLeft == 1 ? "" : "s") + ", or reset your password.");
        }

        //! Step 4 - the current password must be right. A wrong one counts, like sign-in.
        log.info("[changePassword] Step 2: Checking the current password for account {}", account.getId());
        if (!passwords.matches(request.currentPassword(), account.getPasswordHash())) {
            int wrong = account.getFailedLoginCount() + 1;
            boolean lockNow = wrong >= MOST_WRONG_PASSWORDS;
            account.setFailedLoginCount(lockNow ? 0 : wrong);
            account.setLockedUntil(lockNow ? now.plus(LOCKED_FOR) : null);
            // TODO: update user account
            accounts.save(account);

            log.info("[changePassword] Wrong password {} of {} for account {}", wrong, MOST_WRONG_PASSWORDS, account.getId());
            if (lockNow) {
                throw ApiException.conflict("ACCOUNT_LOCKED",
                        "Too many wrong passwords. Try again in " + LOCKED_FOR.toMinutes()
                                + " minutes, or reset your password.");
            }
            throw ApiException.badRequest("CURRENT_PASSWORD_WRONG",
                    "Your current password is not right. " + (MOST_WRONG_PASSWORDS - wrong)
                            + " more wrong one(s) will lock it for " + LOCKED_FOR.toMinutes() + " minutes.");
        }

        //! Step 5 - the new password follows sign-up's rules, and must be a change
        if (passwords.matches(request.newPassword(), account.getPasswordHash())) {
            throw ApiException.badRequest("PASSWORD_UNCHANGED",
                    "The new password is the same as the current one. Choose a different one.");
        }
        utils.checkPassword(request.newPassword(), account.getNormalizedEmail(), account.getNormalizedPhone());

        //! Step 6 - save the new password
        log.info("[changePassword] Step 3: Saving the new password for account {}", account.getId());
        account.setPasswordHash(passwords.encode(request.newPassword()));
        account.setPasswordChangedAt(now);
        account.setMustChangePassword(false);
        account.setFailedLoginCount(0);
        account.setLockedUntil(null);
        // TODO: update user account
        accounts.save(account);

        //! Step 7 - this device stays signed in: it has just proved the password
        session.setAuthenticatedAt(now);
        session.setLastSeenAt(now);
        // TODO: update auth session
        sessions.save(session);

        //! Step 8 - sign out every other device
        // TODO: read auth sessions
        List<AuthSession> others = sessions.findByUserAccountDocsIdAndActiveTrue(account.getId()).stream()
                .filter(one -> !one.getId().equals(session.getId()))
                .toList();
        for (AuthSession one : others) {
            one.setActive(false);
            one.setEndedAt(now);
            one.setEndReason(SessionEndReason.PASSWORD_CHANGED);
        }
        // TODO: update auth sessions
        sessions.saveAll(others);
        log.info("[changePassword] Step 4: Signed account {} out of {} other device(s)", account.getId(), others.size());

        //! Step 9 - tell them by email. Always the LAST thing: an email cannot be taken back.
        if (account.getNormalizedEmail() != null) {
            emails.send(account.getNormalizedEmail(), "Your Orbit Sphere password was changed",
                    "Your password was just changed, and every other device was signed out.\n\n"
                            + "If this was not you, reset your password now with forgot password, "
                            + "and contact support.");
        }
    }

    /**
     * Endpoint #4 — sign in with an email or phone, and a password. Opens the school they used most
     * recently, so the school screens work straight away.
     *
     * <p><b>One answer for an unknown login and a wrong password</b>, so nobody can test which emails
     * have an account. "Not verified" and "turned off" are said only after the right password.
     *
     * <p><b>noRollbackFor:</b> a wrong password is refused, and the wrong-password count must still
     * be saved, or the lock would never close.
     */
    @Transactional(noRollbackFor = ApiException.class)
    public SignedIn signIn(SignInRequest request, String userAgent, String ipAddress) {

        //! Step 1 - find the account by email, or by phone when there is no @
        log.info("[signIn] Step 1: Looking up the account");
        String login = request.login().trim();
        // TODO: read user account
        UserAccount account = login.contains("@")
                ? accounts.findByNormalizedEmail(TextHelper.lowercaseOrNull(login)).orElse(null)
                : accounts.findByNormalizedPhone(utils.normalisePhone(login)).orElse(null);

        //! Step 2 - no account, or one with no password yet (an invite not accepted)
        if (account == null || account.getPasswordHash() == null) {
            passwords.matches(request.password(), noAccountHash);
            throw ApiException.unauthorized("INVALID_CREDENTIALS", WRONG_LOGIN_MESSAGE);
        }

        //! Step 3 - locked after too many wrong passwords. Checked before the password, or the
        //! lock would not stop anybody guessing.
        Instant now = Instant.now();
        if (account.getLockedUntil() != null && now.isBefore(account.getLockedUntil())) {
            long minutesLeft = Duration.between(now, account.getLockedUntil()).toMinutes() + 1;
            throw ApiException.conflict("ACCOUNT_LOCKED",
                    "Too many wrong passwords. Try again in " + minutesLeft + " minute"
                            + (minutesLeft == 1 ? "" : "s") + ", or reset your password.");
        }

        //! Step 4 - a wrong password counts. The fifth in a row locks sign-in.
        log.info("[signIn] Step 2: Checking the password for account {}", account.getId());
        if (!passwords.matches(request.password(), account.getPasswordHash())) {
            int wrong = account.getFailedLoginCount() + 1;
            boolean lockNow = wrong >= MOST_WRONG_PASSWORDS;
            account.setFailedLoginCount(lockNow ? 0 : wrong);
            account.setLockedUntil(lockNow ? now.plus(LOCKED_FOR) : null);
            // TODO: update user account
            accounts.save(account);

            log.info("[signIn] Wrong password {} of {} for account {}", wrong, MOST_WRONG_PASSWORDS, account.getId());
            if (lockNow) {
                throw ApiException.conflict("ACCOUNT_LOCKED",
                        "Too many wrong passwords. Try again in " + LOCKED_FOR.toMinutes()
                                + " minutes, or reset your password.");
            }
            throw ApiException.unauthorized("INVALID_CREDENTIALS", WRONG_LOGIN_MESSAGE);
        }

        //! Step 5 - the password is right. Now it is safe to say why the account cannot be used.
        if (account.getStatus() == UserAccountStatus.PENDING_VERIFICATION) {
            throw ApiException.forbidden("EMAIL_NOT_VERIFIED",
                    "Enter the 6-digit code we emailed you first. To get a new code, use 'Send a "
                            + "new code'.");
        }
        if (account.getStatus() == UserAccountStatus.SUSPENDED
                || account.getStatus() == UserAccountStatus.DISABLED) {
            throw ApiException.forbidden("ACCOUNT_NOT_ACTIVE",
                    "This login has been turned off. Contact support.");
        }

        //! Step 6 - a good sign-in clears the wrong-password count
        account.setFailedLoginCount(0);
        account.setLockedUntil(null);
        account.setLastLoginAt(now);
        // TODO: update user account
        accounts.save(account);

        //! Step 7 - open the school they used most recently. Only an ACTIVE membership can be opened.
        log.info("[signIn] Step 3: Choosing the school to open for account {}", account.getId());
        // TODO: read school memberships
        List<SchoolMembership> rows = memberships.findByUserAccountDocsId(account.getId());
        SchoolMembership opened = rows.stream()
                .filter(one -> one.getStatus() == MembershipStatus.ACTIVE)
                .max(Comparator.comparing(SchoolMembership::getLastUsedAt,
                        Comparator.nullsFirst(Comparator.naturalOrder())))
                .orElse(null);
        if (opened != null) {
            opened.setLastUsedAt(now);
            // TODO: update school membership
            memberships.save(opened);
        }

        //! Step 8 - sign them in on this device, in that school
        log.info("[signIn] Step 4: Signing account {} in, school {}", account.getId(),
                opened == null ? "none" : opened.getSchoolId());
        String refreshToken = utils.newRefreshToken();
        Instant signInEnds = now.plus(SIGN_IN_LASTS);
        AuthSession session = AuthSession.builder()
                .userAccountDocsId(account.getId())
                .schoolId(opened == null ? null : opened.getSchoolId())
                .schoolMembershipDocsId(opened == null ? null : opened.getId())
                .refreshTokenHash(utils.hashRefreshToken(refreshToken))
                .userAgent(userAgent == null || userAgent.length() <= LONGEST_USER_AGENT
                        ? userAgent
                        : userAgent.substring(0, LONGEST_USER_AGENT))
                .ipAddress(ipAddress)
                .authenticatedAt(now)
                .lastSeenAt(now)
                .expiresAt(signInEnds)
                .build();
        // TODO: insert auth session
        AuthSession saved = sessions.save(session);

        //! Step 9 - the signed idtoken. With a school open it also carries the school and, for staff,
        //! the staff member, which is what every school endpoint reads.
        Map<String, String> claims = new HashMap<>();
        claims.put(ACCOUNT_CLAIM, account.getId());
        claims.put(SESSION_CLAIM, saved.getId());
        if (opened != null) {
            claims.put(CurrentSchoolResolver.SCHOOL_CLAIM, opened.getSchoolId());
            if (opened.getPersonType() == PersonType.STAFF) {
                claims.put(CurrentUserResolver.STAFF_CLAIM, opened.getPersonDocsId());
            }
        }
        Instant idTokenEnds = now.plus(ID_TOKEN_LASTS);
        String idToken = idTokens.sign(claims, now, idTokenEnds);

        //! Step 10 - who they are, and the names of their schools
        List<String> schoolIds = rows.stream().map(SchoolMembership::getSchoolId).distinct().toList();
        Map<String, School> schoolsById = Map.of();
        if (!schoolIds.isEmpty()) {
            // TODO: read schools
            schoolsById = schools.findAllById(schoolIds).stream()
                    .collect(Collectors.toMap(School::getId, Function.identity()));
        }
        MeResponse me = utils.buildMe(account, rows, schoolsById, opened == null ? null : opened.getId());

        return new SignedIn(me, idToken, idTokenEnds, refreshToken, signInEnds);
    }

    /**
     * Endpoint #13 — accept a school's invite (#12) with the code, and sign in to that school.
     *
     * <p>Somebody new (their login is INVITED) chooses their password here, and the login becomes
     * ACTIVE. Somebody who already had a login types their own password, which is checked and never
     * changed. Either way the membership becomes ACTIVE and this school is opened on this device.
     *
     * <p><b>One login can hold invites from several schools</b>, one code each, so the code typed is
     * compared with every waiting invite of that login. The one it matches says which school.
     *
     * <p><b>{@code noRollbackFor = ApiException.class}</b>: a wrong code or password saves the wrong
     * try and then refuses, as in #2 and #4.
     *
     * @param userAgent the browser's own name for itself, or null
     * @param ipAddress where the request came from
     */
    @Transactional(noRollbackFor = ApiException.class)
    public SignedIn acceptInvite(AcceptInviteRequest request, String userAgent, String ipAddress) {

        //! Step 1 - find the login by email, or by phone when there is no @
        log.info("[acceptInvite] Step 1: Looking up the login and its waiting invites");
        String login = request.login().trim();
        // TODO: read user account
        UserAccount account = login.contains("@")
                ? accounts.findByNormalizedEmail(TextHelper.lowercaseOrNull(login)).orElse(null)
                : accounts.findByNormalizedPhone(utils.normalisePhone(login)).orElse(null);

        //! Step 2 - its waiting invites that can still be tried. An unknown login has none, and gets
        //! the same refusal as a wrong code, so nothing here says whether a login exists.
        List<OneTimeCode> invites = List.of();
        if (account != null) {
            // TODO: read one time codes
            invites = codes.findAllByUserAccountDocsIdAndPurpose(account.getId(), OneTimeCodePurpose.INVITE);
        }
        Instant now = Instant.now();
        List<OneTimeCode> usable = invites.stream().filter(row -> utils.codeStillUsable(row, now)).toList();
        String codeInvalid = "That code does not work. It may be wrong, already used, more than "
                + SchoolAccessService.INVITE_CODE_WORKS_FOR.toDays() + " days old, or tried too many "
                + "times. Check the email or phone the school invited, or ask the school to send the "
                + "invite again.";

        //! Step 3 - the code must match one of them. A wrong code is a wrong try on every one, since
        //! nothing says which school it was meant for.
        OneTimeCode codeRow = usable.stream().filter(row -> utils.codeMatches(row, request.code())).findFirst().orElse(null);
        if (codeRow == null) {
            for (OneTimeCode row : usable) {
                row.setWrongTries(row.getWrongTries() + 1);
            }
            if (!usable.isEmpty()) {
                // TODO: update one time codes
                codes.saveAll(usable);
            }
            throw ApiException.badRequest("CODE_INVALID", codeInvalid);
        }

        //! Step 4 - the invite must still be waiting, and be this login's
        // TODO: read school membership
        SchoolMembership membership = codeRow.getSchoolMembershipDocsId() == null ? null
                : memberships.findById(codeRow.getSchoolMembershipDocsId()).orElse(null);
        boolean stillWaiting = membership != null
                && membership.getStatus() == MembershipStatus.INVITED
                && account.getId().equals(membership.getUserAccountDocsId());
        if (!stillWaiting) {
            // TODO: delete one time code
            codes.delete(codeRow);
            throw ApiException.badRequest("CODE_INVALID", codeInvalid);
        }

        //! Step 5 - the login itself. Turned off: refused. Already had one: their own password, with the
        //! same lock as sign-in. New (INVITED, or a sign-up never finished): the password they choose.
        log.info("[acceptInvite] Step 2: Code right for invite {}, checking the password", membership.getId());
        if (account.getStatus() == UserAccountStatus.SUSPENDED
                || account.getStatus() == UserAccountStatus.DISABLED) {
            throw ApiException.forbidden("ACCOUNT_NOT_ACTIVE",
                    "This login has been turned off. Contact support.");
        }
        boolean hadLoginAlready = account.getStatus() == UserAccountStatus.ACTIVE;
        if (hadLoginAlready) {
            if (account.getLockedUntil() != null && now.isBefore(account.getLockedUntil())) {
                long minutesLeft = Duration.between(now, account.getLockedUntil()).toMinutes() + 1;
                throw ApiException.conflict("ACCOUNT_LOCKED",
                        "Too many wrong passwords. Try again in " + minutesLeft + " minute"
                                + (minutesLeft == 1 ? "" : "s") + ", or reset your password.");
            }
            if (!passwords.matches(request.password(), account.getPasswordHash())) {
                int wrong = account.getFailedLoginCount() + 1;
                boolean lockNow = wrong >= MOST_WRONG_PASSWORDS;
                account.setFailedLoginCount(lockNow ? 0 : wrong);
                account.setLockedUntil(lockNow ? now.plus(LOCKED_FOR) : null);
                // TODO: update user account
                accounts.save(account);
                log.info("[acceptInvite] Wrong password {} of {} for account {}", wrong, MOST_WRONG_PASSWORDS, account.getId());
                if (lockNow) {
                    throw ApiException.conflict("ACCOUNT_LOCKED",
                            "Too many wrong passwords. Try again in " + LOCKED_FOR.toMinutes()
                                    + " minutes, or reset your password.");
                }
                throw ApiException.unauthorized("INVALID_CREDENTIALS",
                        "You already have an Orbit Sphere login, so use your own password, not a new "
                                + "one. If you forgot it, use 'Forgot password' and then accept the invite.");
            }
        } else {
            utils.checkPassword(request.password(), account.getNormalizedEmail(), account.getNormalizedPhone());
            account.setPasswordHash(passwords.encode(request.password()));
            account.setPasswordChangedAt(now);
            account.setStatus(UserAccountStatus.ACTIVE);
        }

        //! Step 6 - the login is usable. The code went to the login's email when it has one, so
        //! entering it proves that email.
        log.info("[acceptInvite] Step 3: Joining account {} to school {}", account.getId(), membership.getSchoolId());
        if (account.getNormalizedEmail() != null && account.getEmailVerifiedAt() == null) {
            account.setEmailVerifiedAt(now);
        }
        account.setFailedLoginCount(0);
        account.setLockedUntil(null);
        account.setLastLoginAt(now);
        // TODO: update user account
        accounts.save(account);

        //! Step 7 - they are in the school now
        membership.setStatus(MembershipStatus.ACTIVE);
        membership.setJoinedAt(now);
        membership.setLastUsedAt(now);
        membership.setStatusChangedByDocsId(account.getId());
        membership.setStatusChangedAt(now);
        // TODO: update school membership
        memberships.save(membership);

        //! Step 8 - a code works once
        // TODO: delete one time code
        codes.delete(codeRow);

        //! Step 9 - sign them in on this device, with this school open
        String refreshToken = utils.newRefreshToken();
        Instant signInEnds = now.plus(SIGN_IN_LASTS);
        AuthSession session = AuthSession.builder()
                .userAccountDocsId(account.getId())
                .schoolId(membership.getSchoolId())
                .schoolMembershipDocsId(membership.getId())
                .refreshTokenHash(utils.hashRefreshToken(refreshToken))
                .userAgent(userAgent == null || userAgent.length() <= LONGEST_USER_AGENT
                        ? userAgent
                        : userAgent.substring(0, LONGEST_USER_AGENT))
                .ipAddress(ipAddress)
                .authenticatedAt(now)
                .lastSeenAt(now)
                .expiresAt(signInEnds)
                .build();
        // TODO: insert auth session
        AuthSession saved = sessions.save(session);

        //! Step 10 - the signed idtoken, carrying the school and the staff member
        Map<String, String> claims = new HashMap<>();
        claims.put(ACCOUNT_CLAIM, account.getId());
        claims.put(SESSION_CLAIM, saved.getId());
        claims.put(CurrentSchoolResolver.SCHOOL_CLAIM, membership.getSchoolId());
        if (membership.getPersonType() == PersonType.STAFF) {
            claims.put(CurrentUserResolver.STAFF_CLAIM, membership.getPersonDocsId());
        }
        Instant idTokenEnds = now.plus(ID_TOKEN_LASTS);
        String idToken = idTokens.sign(claims, now, idTokenEnds);

        //! Step 11 - who they are, with every school they belong to
        // TODO: read school memberships
        List<SchoolMembership> rows = memberships.findByUserAccountDocsId(account.getId());
        List<String> schoolIds = rows.stream().map(SchoolMembership::getSchoolId).distinct().toList();
        // TODO: read schools
        Map<String, School> schoolsById = schools.findAllById(schoolIds).stream()
                .collect(Collectors.toMap(School::getId, Function.identity()));
        MeResponse me = utils.buildMe(account, rows, schoolsById, membership.getId());

        log.info("[acceptInvite] Done: account {} joined school {} ({})", account.getId(), membership.getSchoolId(),
                hadLoginAlready ? "an existing login" : "a new login");
        return new SignedIn(me, idToken, idTokenEnds, refreshToken, signInEnds);
    }

    /**
     * Endpoint #6 — sign out on this device. Other devices stay signed in.
     *
     * <p><b>The session is found from the refresh token</b>, not the idtoken. The idtoken runs out
     * after 15 minutes, and signing out must still work after that.
     *
     * <p><b>Never refused.</b> No cookie, an unknown one, or a session already ended all end the
     * same way: the controller clears the cookies, and the person is signed out.
     *
     * @param refreshToken the refreshtoken cookie, or null when there is none
     */
    public void signOut(String refreshToken) {

        //! Step 1 - no refresh cookie means there is no session to end here
        if (refreshToken == null || refreshToken.isBlank()) {
            log.info("[signOut] Step 1: No refresh cookie, nothing to end");
            return;
        }

        //! Step 2 - find this device's session. Unknown or already ended: nothing to do.
        // TODO: read auth session
        AuthSession session = sessions.findByRefreshTokenHash(utils.hashRefreshToken(refreshToken)).orElse(null);
        if (session == null || !Boolean.TRUE.equals(session.getActive())) {
            log.info("[signOut] Step 2: The session is unknown or already ended");
            return;
        }

        //! Step 3 - end it. The refresh token stops working, and #5 refuses its idtoken at once.
        log.info("[signOut] Step 3: Ending session {} of account {}", session.getId(), session.getUserAccountDocsId());
        session.setActive(false);
        session.setEndedAt(Instant.now());
        session.setEndReason(SessionEndReason.SIGNED_OUT);
        // TODO: update auth session
        sessions.save(session);
    }

    /**
     * Endpoint #7 — stay signed in. Swaps both cookies for new ones. The app calls it quietly when
     * the 15-minute idtoken is about to run out.
     *
     * <p><b>This is where changes reach a device that is already signed in.</b> A sign-out, a new
     * password, a login turned off, or a school membership that has ended all take effect here.
     *
     * <p><b>The refresh token is swapped on every call</b>, so an old copy stops working. The sign-in
     * is extended to 30 days from now: somebody who uses the app at least once a month stays signed in.
     *
     * <p><b>A refusal writes nothing and clears no cookie.</b> Two tabs can refresh at the same moment
     * with the same token; the second is refused, but the browser already holds the first one's new
     * cookies, so clearing them would sign out a person who is fine.
     *
     * @param refreshToken the refreshtoken cookie, or null when there is none
     */
    @Transactional
    public SignedIn refresh(String refreshToken) {

        //! Step 1 - there has to be a refresh cookie
        if (refreshToken == null || refreshToken.isBlank()) {
            throw ApiException.unauthorized("SESSION_ENDED",
                    "This browser is not signed in, or the sign-in has ended. Sign in again.");
        }

        //! Step 2 - its session must still be open. A token that was already swapped finds nothing.
        // TODO: read auth session
        AuthSession session = sessions.findByRefreshTokenHash(utils.hashRefreshToken(refreshToken)).orElse(null);
        Instant now = Instant.now();
        boolean sessionOpen = session != null
                && Boolean.TRUE.equals(session.getActive())
                && now.isBefore(session.getExpiresAt());

        //! Step 3 - the account must exist, and its password must not have changed since sign-in
        // TODO: read user account
        UserAccount account = sessionOpen ? accounts.findById(session.getUserAccountDocsId()).orElse(null) : null;
        boolean startedBeforePasswordChange = account != null
                && account.getPasswordChangedAt() != null
                && session.getAuthenticatedAt().isBefore(account.getPasswordChangedAt());
        if (account == null || startedBeforePasswordChange) {
            log.info("[refresh] Step 1: Refused, the session is unknown, ended or out of date");
            throw ApiException.unauthorized("SESSION_ENDED",
                    "This sign-in has ended: you signed out, it ran out, it was replaced, or the "
                            + "password was changed. Sign in again.");
        }
        log.info("[refresh] Step 1: Refreshing session {} of account {}", session.getId(), account.getId());

        //! Step 4 - a login the platform has turned off cannot be used
        if (account.getStatus() == UserAccountStatus.SUSPENDED
                || account.getStatus() == UserAccountStatus.DISABLED) {
            throw ApiException.forbidden("ACCOUNT_NOT_ACTIVE",
                    "This login has been turned off. Contact support.");
        }

        //! Step 5 - the open school must still be allowed. If its membership is no longer ACTIVE,
        //! the school is closed in this session; they stay signed in, with no school open.
        SchoolMembership opened = null;
        if (session.getSchoolMembershipDocsId() != null) {
            // TODO: read school membership
            opened = memberships.findById(session.getSchoolMembershipDocsId())
                    .filter(one -> account.getId().equals(one.getUserAccountDocsId()))
                    .filter(one -> one.getStatus() == MembershipStatus.ACTIVE)
                    .orElse(null);
            if (opened == null) {
                log.info("[refresh] Step 2: The open school is no longer allowed, closing it");
                session.setSchoolId(null);
                session.setSchoolMembershipDocsId(null);
            }
        }

        //! Step 6 - a new refresh token, and 30 more days
        String newRefreshToken = utils.newRefreshToken();
        Instant signInEnds = now.plus(SIGN_IN_LASTS);
        session.setRefreshTokenHash(utils.hashRefreshToken(newRefreshToken));
        session.setLastSeenAt(now);
        session.setExpiresAt(signInEnds);
        // TODO: update auth session
        sessions.save(session);

        //! Step 7 - a new idtoken, with the school and staff id when a school is open
        Map<String, String> claims = new HashMap<>();
        claims.put(ACCOUNT_CLAIM, account.getId());
        claims.put(SESSION_CLAIM, session.getId());
        if (opened != null) {
            claims.put(CurrentSchoolResolver.SCHOOL_CLAIM, opened.getSchoolId());
            if (opened.getPersonType() == PersonType.STAFF) {
                claims.put(CurrentUserResolver.STAFF_CLAIM, opened.getPersonDocsId());
            }
        }
        Instant idTokenEnds = now.plus(ID_TOKEN_LASTS);
        String idToken = idTokens.sign(claims, now, idTokenEnds);

        // No "who am I" here: refresh runs every 15 minutes and the app already knows.
        return new SignedIn(null, idToken, idTokenEnds, newRefreshToken, signInEnds);
    }

    /**
     * Endpoint #8 — a signed-in owner sets up their school. Makes the school, its roles and number
     * sequences, a free trial, the owner's Staff record and their membership, and opens that school
     * in this session.
     *
     * <p><b>All or nothing.</b> One transaction: if any part fails, no school is left half made.
     *
     * <p><b>It reuses the platform's own steps</b> to create a school (core #1), provision it (core
     * #2) and give it a subscription (plans #13), so a school set up here is the same as one an
     * operator makes. The subscription is what makes the school ACTIVE. The Staff record is written
     * here, because the staff endpoint reads the school from the cookie, and there is none yet.
     *
     * @param accountDocsId from the idtoken, or null when there is none
     * @param sessionDocsId from the idtoken, or null when there is none
     */
    @Transactional
    public SignedIn setupSchool(String accountDocsId, String sessionDocsId, SchoolSetupRequest request) {

        //! Step 1 - there has to be a sign-in
        log.info("[setupSchool] Step 1: Checking the sign-in for account {}", accountDocsId);
        if (accountDocsId == null || sessionDocsId == null) {
            throw ApiException.unauthorized("NOT_SIGNED_IN",
                    "Nobody is signed in on this browser. Sign in first.");
        }

        //! Step 2 - the session must still be open, belong to this account, and have started after
        //! the last password change. The same check as #5.
        // TODO: read auth session
        AuthSession session = sessions.findById(sessionDocsId).orElse(null);
        Instant now = Instant.now();
        boolean sessionOpen = session != null
                && accountDocsId.equals(session.getUserAccountDocsId())
                && Boolean.TRUE.equals(session.getActive())
                && now.isBefore(session.getExpiresAt());

        // TODO: read user account
        UserAccount account = sessionOpen ? accounts.findById(accountDocsId).orElse(null) : null;
        boolean startedBeforePasswordChange = account != null
                && account.getPasswordChangedAt() != null
                && session.getAuthenticatedAt().isBefore(account.getPasswordChangedAt());
        if (account == null || startedBeforePasswordChange) {
            throw ApiException.unauthorized("NOT_SIGNED_IN",
                    "This sign-in has ended: you signed out, it ran out, or the password was "
                            + "changed. Sign in again.");
        }
        if (account.getStatus() != UserAccountStatus.ACTIVE) {
            throw ApiException.forbidden("ACCOUNT_NOT_ACTIVE",
                    "This login has been turned off. Contact support.");
        }

        //! Step 3 - one school per owner for now. A membership in any status counts.
        // TODO: read school memberships
        if (!memberships.findByUserAccountDocsId(accountDocsId).isEmpty()) {
            throw ApiException.conflict("SCHOOL_ALREADY_SET_UP",
                    "This login already belongs to a school. Setting up a second one is not "
                            + "possible yet.");
        }

        //! Step 4 - the trial plan from the server settings, which has to be published
        log.info("[setupSchool] Step 2: Finding the trial plan '{}'", trialPlanCode);
        if (trialPlanCode == null || trialPlanCode.isBlank()) {
            throw ApiException.conflict("TRIAL_PLAN_NOT_SET",
                    "New schools cannot be set up yet: the server has no trial plan. Set "
                            + "app.signup.trial-plan-code to a published plan.");
        }
        // TODO: read plan definitions
        PlanDefinition trialPlan = plans.findByPlanCode(trialPlanCode.trim())
                .filter(plan -> plan.getStatus() == PlanStatus.ACTIVE)
                .orElseThrow(() -> ApiException.conflict("TRIAL_PLAN_NOT_SET",
                        "New schools cannot be set up yet: the trial plan '" + trialPlanCode
                                + "' does not exist or is not published."));

        //! Step 5 - the owner's phone, for the school and their Staff record: the account's, or the
        //! one given here when the account has none
        String ownerPhone = account.getNormalizedPhone() != null
                ? account.getNormalizedPhone()
                : PhoneNumbers.join(request.you().phoneCountryCode(), request.you().phoneNumber());
        if (ownerPhone == null) {
            throw ApiException.badRequest("STAFF_PHONE_REQUIRED",
                    "Your staff record needs a phone number, and you did not give one at sign-up. "
                            + "Send it as you.phoneNumber.");
        }

        //! Step 5b - the owner's email, the same way: the account's, or the one given here
        String ownerEmail = account.getNormalizedEmail() != null
                ? account.getNormalizedEmail()
                : TextHelper.lowercaseOrNull(request.you().emailAddress());
        if (ownerEmail == null) {
            throw ApiException.badRequest("STAFF_EMAIL_REQUIRED",
                    "Your staff record needs an email address, and your account has none. Send it "
                            + "as you.emailAddress.");
        }

        //! Step 6 - the school, made the same way as core #1. It starts PROVISIONING. The account
        //! holder, phone and email are the owner's own, from their account.
        log.info("[setupSchool] Step 3: Creating the school '{}'", request.school().subdomain());
        SchoolSetupRequest.SchoolDetails details = request.school();
        String schoolId = schoolPlatform.createNewSchool(new SchoolCreateRequest(
                details.schoolName(), account.getFullName(), details.subdomain(),
                ownerPhone, ownerEmail, details.defaultLocale(),
                details.defaultTimeZone(), details.countryCode(), details.addressLine(),
                details.city(), details.stateOrProvince(), details.postalCode())).schoolId();

        //! Step 7 - its roles and number sequences, the same as core #2
        log.info("[setupSchool] Step 4: Adding roles and number sequences to school {}", schoolId);
        schoolPlatform.completeProvisioning(schoolId);

        //! Step 8 - a free trial, the same as plans #13. With setup complete, this makes the school
        //! ACTIVE, so the owner can work at once.
        log.info("[setupSchool] Step 5: Starting a {}-day trial of {}", trialDays,
                trialPlan.getPlanCode());
        subscriptions.createSubscription(schoolId, new SubscriptionCreateRequest(
                trialPlan.getPlanCode(), true, BillingCycle.CUSTOM,
                now, now.plus(Duration.ofDays(trialDays)), false, BigDecimal.ZERO, null, null,
                null, "Free trial from school setup"));

        //! Step 9 - the owner's Staff record: name, phone and email from their account. The template
        //! must match StaffService #1: the first number taken fixes the shape for the school.
        log.info("[setupSchool] Step 6: Adding the owner as staff of school {}", schoolId);
        String employeeNo = numberSequences.next(schoolId, NumberSequenceType.EMPLOYEE_NUMBER, "EMP/{YYYY}/{MM}/");
        Staff owner = Staff.builder()
                .schoolId(schoolId)
                .employeeNo(employeeNo)
                .fullName(account.getFullName())
                .dateOfBirth(request.you().dateOfBirth())
                .gender(request.you().gender())
                .preferredLanguage(details.defaultLocale())
                .phoneNumber(ownerPhone)
                .emailAddress(ownerEmail)
                .accountOwner(true)
                .build();
        // TODO: insert staff
        Staff savedOwner = staff.save(owner);

        //! Step 10 - the owner's membership, as the school's admin and its account owner, who can
        //! never be removed
        SchoolMembership membership = SchoolMembership.builder()
                .schoolId(schoolId)
                .userAccountDocsId(accountDocsId)
                .personType(PersonType.STAFF)
                .personDocsId(savedOwner.getId())
                .roleKeys(new ArrayList<>(List.of("SCHOOL_ADMIN")))
                .status(MembershipStatus.ACTIVE)
                .accountOwner(true)
                .joinedAt(now)
                .lastUsedAt(now)
                .build();
        // TODO: insert school membership
        SchoolMembership savedMembership = memberships.save(membership);

        //! Step 11 - open the school in this session. Saving the session also stops a second setup
        //! running at the same moment: its save fails on the version, and all of it is undone.
        session.setSchoolId(schoolId);
        session.setSchoolMembershipDocsId(savedMembership.getId());
        // TODO: update auth session
        sessions.save(session);

        //! Step 12 - a new idtoken that carries the school and the owner's staff id
        Map<String, String> claims = new HashMap<>();
        claims.put(ACCOUNT_CLAIM, accountDocsId);
        claims.put(SESSION_CLAIM, sessionDocsId);
        claims.put(CurrentSchoolResolver.SCHOOL_CLAIM, schoolId);
        claims.put(CurrentUserResolver.STAFF_CLAIM, savedOwner.getId());
        Instant idTokenEnds = now.plus(ID_TOKEN_LASTS);
        String idToken = idTokens.sign(claims, now, idTokenEnds);

        //! Step 13 - who they are, now with their school
        // TODO: read school
        School school = schools.findById(schoolId).orElseThrow();
        MeResponse me = utils.buildMe(account, List.of(savedMembership), Map.of(schoolId, school),
                savedMembership.getId());

        log.info("[setupSchool] Done: school {} is set up for account {}", schoolId, accountDocsId);
        // The refresh token does not change, so none is passed back.
        return new SignedIn(me, idToken, idTokenEnds, null, null);
    }

    /**
     * Endpoint #5 — who is signed in, and every school they belong to. {@code needsSchoolSetup} tells
     * the app to show "Set up your school".
     *
     * <p><b>The cookie is not enough on its own.</b> It is checked against the saved session, so
     * signing out, a session running out, or a password change ends it at once, not 15 minutes later.
     *
     * @param accountDocsId from the idtoken, or null when there is none
     * @param sessionDocsId from the idtoken, or null when there is none
     */
    public MeResponse me(String accountDocsId, String sessionDocsId) {

        //! Step 1 - there has to be a sign-in: a cookie naming an account and a session.
        log.info("[me] Step 1: Checking the sign-in for account {}", accountDocsId);
        if (accountDocsId == null || sessionDocsId == null) {
            throw ApiException.unauthorized("NOT_SIGNED_IN",
                    "Nobody is signed in on this browser. Sign in first.");
        }

        //! Step 2 - the session must still be open, and must belong to this account
        // TODO: read auth session
        AuthSession session = sessions.findById(sessionDocsId).orElse(null);
        Instant now = Instant.now();
        boolean sessionOpen = session != null
                && accountDocsId.equals(session.getUserAccountDocsId())
                && Boolean.TRUE.equals(session.getActive())
                && now.isBefore(session.getExpiresAt());

        // TODO: read user account
        UserAccount account = sessionOpen ? accounts.findById(accountDocsId).orElse(null) : null;

        //! Step 3 - a password change ends every session that started before it
        boolean startedBeforePasswordChange = account != null
                && account.getPasswordChangedAt() != null
                && session.getAuthenticatedAt().isBefore(account.getPasswordChangedAt());
        if (account == null || startedBeforePasswordChange) {
            throw ApiException.unauthorized("NOT_SIGNED_IN",
                    "This sign-in has ended: you signed out, it ran out, or the password was "
                            + "changed. Sign in again.");
        }

        //! Step 4 - a login the platform has turned off cannot be used
        if (account.getStatus() == UserAccountStatus.SUSPENDED
                || account.getStatus() == UserAccountStatus.DISABLED) {
            throw ApiException.forbidden("ACCOUNT_NOT_ACTIVE",
                    "This login has been turned off. Contact support.");
        }

        //! Step 5 - every school they belong to, and those schools' names
        log.info("[me] Step 2: Reading the schools of account {}", accountDocsId);
        // TODO: read school memberships
        List<SchoolMembership> rows = memberships.findByUserAccountDocsId(accountDocsId);

        List<String> schoolIds = rows.stream().map(SchoolMembership::getSchoolId).distinct().toList();
        Map<String, School> schoolsById = Map.of();
        if (!schoolIds.isEmpty()) {
            // TODO: read schools
            schoolsById = schools.findAllById(schoolIds).stream()
                    .collect(Collectors.toMap(School::getId, Function.identity()));
        }

        return utils.buildMe(account, rows, schoolsById, session.getSchoolMembershipDocsId());
    }
}
