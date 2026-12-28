package com.orbitastra.backend.services.identity;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.List;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.orbitastra.backend.common.error.exception.ApiException;
import com.orbitastra.backend.common.mail.EmailSender;
import com.orbitastra.backend.common.text.TextHelper;
import com.orbitastra.backend.dto.identity.platform.response.PlatformMeResponse;
import com.orbitastra.backend.dto.identity.auth.request.SignInRequest;
import com.orbitastra.backend.dto.identity.platform.request.AddPlatformUserRequest;
import com.orbitastra.backend.dto.identity.platform.request.PlatformSignInRequest;
import com.orbitastra.backend.dto.identity.platform.request.ReinvitePlatformUserRequest;
import com.orbitastra.backend.dto.identity.platform.response.AddPlatformUserResponse;
import com.orbitastra.backend.dto.identity.platform.response.PlatformUserResponse;
import com.orbitastra.backend.models.identity.AuthSession;
import com.orbitastra.backend.models.identity.OneTimeCode;
import com.orbitastra.backend.models.identity.UserAccount;
import com.orbitastra.backend.models.identity.enums.OneTimeCodePurpose;
import com.orbitastra.backend.models.identity.enums.SessionEndReason;
import com.orbitastra.backend.models.identity.enums.UserAccountStatus;
import com.orbitastra.backend.repositories.identity.authsession.AuthSessionRepository;
import com.orbitastra.backend.repositories.identity.onetimecode.OneTimeCodeRepository;
import com.orbitastra.backend.repositories.identity.useraccount.UserAccountRepository;
import com.orbitastra.backend.services.identity.utils.AuthServiceUtils;
import com.orbitastra.backend.services.identity.utils.PlatformAuthServiceUtils;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

/**
 * Who may use /platform/**. A platform user signs in like everybody else (#4); this only checks
 * that the signed-in account has {@code platformUser} = true.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class PlatformAuthService {

    private final UserAccountRepository accounts;
    private final AuthSessionRepository sessions;
    private final OneTimeCodeRepository codes;
    private final AuthServiceUtils utils;
    private final PlatformAuthServiceUtils platformUtils;

    /**
     * The platform access key, from {@code app.platform.access-key}. Set {@code PLATFORM_ACCESS_KEY} in
     * any real deployment; the fallback in application.properties is for development, and the web app
     * knows it too.
     */
    @Value("${app.platform.access-key}")
    private String platformAccessKey;
    private final AuthService authService;
    private final EmailSender emails;

    // The same as AuthService: BCrypt, made here rather than a Spring bean.
    private final BCryptPasswordEncoder passwords = new BCryptPasswordEncoder();

    /**
     * Endpoint #18 — the signed-in platform user. The platform guard runs this same check before
     * every /platform/** endpoint, so a flag turned off works on the very next request.
     *
     * @param accountDocsId from the idtoken, or null when nobody is signed in
     * @param sessionDocsId from the idtoken, or null when nobody is signed in
     */
    public PlatformMeResponse me(String accountDocsId, String sessionDocsId) {

        //! Step 1 - there has to be a sign-in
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

        //! Step 3 - only a platform user
        if (!Boolean.TRUE.equals(account.getPlatformUser())) {
            log.info("[me] Account {} is not a platform user", account.getId());
            throw ApiException.forbidden("NOT_PLATFORM_USER",
                    "This login is not a platform user, so it cannot use the platform pages.");
        }

        return new PlatformMeResponse(account.getId(), account.getFullName(), account.getNormalizedEmail(),
                account.getPlatformUserSince(), Boolean.TRUE.equals(account.getMustChangePassword()));
    }


    /**
     * Endpoint #23 — sign in to the platform. The access key first, then the same sign-in as #4,
     * then the account must be a platform user.
     *
     * <p><b>The key is checked before anything else</b>, and before any database read: a caller
     * without it learns nothing, not even whether the login exists.
     *
     * <p><b>A sign-in that turns out not to be a platform user is ended at once.</b> #4 has already
     * opened a session by the time we know, and a session that was never handed out as a cookie must
     * not stay open. The wrong-password count and the lock come from #4 unchanged.
     *
     * @param userAgent the browser, for the session row
     * @param ipAddress the caller's address, for the session row
     */
    public PlatformSignedIn signIn(PlatformSignInRequest request, String userAgent, String ipAddress) {

        //! Step 1 - the access key, before anything else
        log.info("[platformSignIn] Step 1: Checking the platform access key");
        //! Compared byte by byte to the end, so how long it takes says nothing about how much of the key
        //! was right.
        boolean keyMatches = MessageDigest.isEqual(
                platformAccessKey.getBytes(StandardCharsets.UTF_8),
                request.accessKey().getBytes(StandardCharsets.UTF_8));
        if (!keyMatches) {
            throw ApiException.forbidden("PLATFORM_KEY_INVALID",
                    "That platform access key is wrong.");
        }

        //! Step 2 - the same sign-in as #4: login, password, lock, status
        log.info("[platformSignIn] Step 2: Signing in with login and password");
        SignedIn signedIn = authService.signIn(new SignInRequest(request.login(), request.password()),
                userAgent, ipAddress);

        //! Step 3 - only a platform user. Anybody else is signed straight back out.
        // TODO: read user account
        UserAccount account = accounts.findById(signedIn.me().userAccountDocsId()).orElse(null);
        if (account == null || !Boolean.TRUE.equals(account.getPlatformUser())) {
            log.info("[platformSignIn] Account {} is not a platform user; ending the session",
                    signedIn.me().userAccountDocsId());
            // TODO: read auth session
            sessions.findByRefreshTokenHash(utils.hashRefreshToken(signedIn.refreshToken()))
                    .ifPresent(session -> {
                        session.setActive(false);
                        session.setEndedAt(Instant.now());
                        session.setEndReason(SessionEndReason.SIGNED_OUT);
                        // TODO: update auth session
                        sessions.save(session);
                    });
            throw ApiException.forbidden("NOT_PLATFORM_USER",
                    "This login is not a platform user, so it cannot use the platform pages.");
        }

        log.info("[platformSignIn] Step 3: Platform user {} signed in", account.getId());
        PlatformMeResponse me = new PlatformMeResponse(account.getId(), account.getFullName(),
                account.getNormalizedEmail(), account.getPlatformUserSince(),
                Boolean.TRUE.equals(account.getMustChangePassword()));
        return new PlatformSignedIn(me, signedIn);
    }

    /**
     * Endpoint #19 — make a NEW account that is a platform user. The platform guard has already
     * checked that the caller is a platform user, before this runs.
     *
     * <p>The admin chooses the first password. One email carries it and a 6-digit code. The person
     * enters both with Verify Email (#2), which makes the account ACTIVE and signs them in. The account
     * has {@code mustChangePassword} = true, so the app asks them to choose their own (#11).
     *
     * <p>An email that already has an account is refused: platform users added here are always new
     * accounts.
     *
     * <p>{@code @Transactional}: the account and its code are saved together. The email is sent last.
     *
     * @param addedByDocsId the platform user doing it, from the idtoken
     */
    @Transactional
    public AddPlatformUserResponse addPlatformUser(String addedByDocsId, AddPlatformUserRequest request) {

        //! Step 1 - check the email and the password
        log.info("[addPlatformUser] Step 1: Account {} is adding a platform user", addedByDocsId);
        String email = TextHelper.lowercaseOrNull(request.emailAddress());
        utils.checkPassword(request.password(), email, null);

        //! Step 2 - the email must not have an account yet
        // TODO: check user account exists
        boolean taken = accounts.findByNormalizedEmail(email).isPresent();
        if (taken) {
            throw ApiException.conflict("ACCOUNT_ALREADY_EXISTS",
                    "This email already has an account. A platform user added here must be a new "
                            + "account: use another email.");
        }

        //! Step 3 - get the account and its code ready
        log.info("[addPlatformUser] Step 3: Preparing the account and a 6-digit code");
        Instant now = Instant.now();
        UserAccount account = UserAccount.builder()
                .fullName(request.fullName().trim())
                .normalizedEmail(email)
                .passwordHash(passwords.encode(request.password()))
                .passwordChangedAt(now)
                .status(UserAccountStatus.PENDING_VERIFICATION)
                .mustChangePassword(true)
                .platformUser(true)
                .platformUserSince(now)
                .platformUserAddedByDocsId(addedByDocsId)
                .build();

        String code = utils.newCode();
        OneTimeCode codeRow = OneTimeCode.builder()
                .purpose(OneTimeCodePurpose.VERIFY_EMAIL)
                .build();
        utils.putNewCodeOn(codeRow, code, AuthService.EMAIL_CODE_WORKS_FOR, now);

        //! Step 4 - save them together, so there is never an account without its code
        // TODO: insert user account
        UserAccount saved = accounts.save(account);

        codeRow.setUserAccountDocsId(saved.getId());
        // TODO: insert one time code
        codes.save(codeRow);
        log.info("[addPlatformUser] Step 4: Platform user {} saved, waiting for the email to be verified",
                saved.getId());

        //! Step 5 - email the password and the code. Always the LAST thing: an email cannot be taken
        //! back. With email switched off the email is written to the log, so the password is left out.
        long minutes = AuthService.EMAIL_CODE_WORKS_FOR.toMinutes();
        boolean sent = emails.send(email, "You are now an Orbit Sphere platform user",
                platformUtils.inviteEmailText(saved.getFullName(), email, request.password(), code, minutes,
                        emails.isEnabled(), false));
        log.info("[addPlatformUser] Step 5: Email for account {} {}", saved.getId(), sent ? "sent" : "not sent");
        String nextStep = platformUtils.inviteNextStep(sent, emails.isEnabled(), email, minutes);

        return new AddPlatformUserResponse(saved.getId(), saved.getFullName(), saved.getNormalizedEmail(),
                saved.getStatus(), saved.getPlatformUserSince(), saved.getPlatformUserAddedByDocsId(), sent,
                nextStep);
    }

    /**
     * Endpoint #22 — send the invite again, with a new password: for a platform user added with #19
     * who never verified their email (the email was lost, or the code ran out).
     *
     * <p>The new password and a new code replace the old ones, so an old email no longer works.
     * Only for an account still waiting: a verified one uses forgot password (#9) instead.
     *
     * <p>{@code @Transactional}: the account and its code are saved together. The email is sent last.
     */
    @Transactional
    public AddPlatformUserResponse reinvitePlatformUser(String userAccountDocsId, ReinvitePlatformUserRequest request) {

        //! Step 1 - it must be a platform user still waiting for its code
        log.info("[reinvitePlatformUser] Step 1: Reading platform user {}", userAccountDocsId);
        // TODO: read user account
        UserAccount account = accounts.findById(userAccountDocsId).orElse(null);
        if (account == null || !Boolean.TRUE.equals(account.getPlatformUser())) {
            throw ApiException.notFound("PLATFORM_USER_NOT_FOUND",
                    "There is no platform user with this id.");
        }
        if (account.getStatus() != UserAccountStatus.PENDING_VERIFICATION) {
            throw ApiException.conflict("ALREADY_VERIFIED",
                    "This platform user has already verified their email, so there is nothing to send "
                            + "again. If they forgot their password, they can use 'Forgot password'.");
        }

        //! Step 2 - check the new password
        utils.checkPassword(request.password(), account.getNormalizedEmail(), account.getNormalizedPhone());

        //! Step 3 - not too soon, and not too many. Refuses with how long to wait.
        Instant now = Instant.now();
        // TODO: read one time code
        OneTimeCode codeRow = codes.findByUserAccountDocsIdAndPurpose(account.getId(),
                OneTimeCodePurpose.VERIFY_EMAIL).orElse(null);
        if (codeRow != null) {
            utils.checkCodeNotAskedTooOften(codeRow, now);
        }

        //! Step 4 - a new password and a new code. A code row deleted by the database after it ran out
        //! is made again.
        log.info("[reinvitePlatformUser] Step 4: New password and code for account {}", account.getId());
        account.setPasswordHash(passwords.encode(request.password()));
        account.setPasswordChangedAt(now);
        account.setMustChangePassword(true);

        String code = utils.newCode();
        if (codeRow == null) {
            codeRow = OneTimeCode.builder()
                    .userAccountDocsId(account.getId())
                    .purpose(OneTimeCodePurpose.VERIFY_EMAIL)
                    .build();
        }
        utils.putNewCodeOn(codeRow, code, AuthService.EMAIL_CODE_WORKS_FOR, now);

        // TODO: update user account
        UserAccount saved = accounts.save(account);
        // TODO: insert or update one time code
        codes.save(codeRow);

        //! Step 5 - email the new password and code. Always the LAST thing.
        long minutes = AuthService.EMAIL_CODE_WORKS_FOR.toMinutes();
        String email = saved.getNormalizedEmail();
        boolean sent = emails.send(email, "Your Orbit Sphere platform user invite, sent again",
                platformUtils.inviteEmailText(saved.getFullName(), email, request.password(), code, minutes,
                        emails.isEnabled(), true));
        log.info("[reinvitePlatformUser] Step 5: Email for account {} {}", saved.getId(), sent ? "sent" : "not sent");
        String nextStep = platformUtils.inviteNextStep(sent, emails.isEnabled(), email, minutes);

        return new AddPlatformUserResponse(saved.getId(), saved.getFullName(), saved.getNormalizedEmail(),
                saved.getStatus(), saved.getPlatformUserSince(), saved.getPlatformUserAddedByDocsId(), sent,
                nextStep);
    }

    /**
     * Endpoint #20 — every platform user, the oldest first. The platform guard has already checked the
     * caller. There are only ever a few, so it is not paged.
     */
    public List<PlatformUserResponse> listPlatformUsers() {

        //! Step 1 - read every platform user
        log.info("[listPlatformUsers] Step 1: Reading the platform users");
        // TODO: read user accounts
        List<UserAccount> platformUsers = accounts.findByPlatformUserTrueOrderByPlatformUserSinceAsc();

        return platformUsers.stream()
                .map(account -> new PlatformUserResponse(account.getId(), account.getFullName(),
                        account.getNormalizedEmail(), account.getPlatformUserSince(),
                        account.getPlatformUserAddedByDocsId(), account.getStatus()))
                .toList();
    }

    /**
     * Endpoint #21 — stop an account being a platform user. The account itself stays: they can still
     * sign in, they just cannot use the platform pages. It works on their very next request.
     *
     * <p>There must always be one ACTIVE platform user left, or nobody could add one again.
     *
     * @param removedByDocsId the platform user doing it, from the idtoken
     */
    public void removePlatformUser(String removedByDocsId, String userAccountDocsId) {

        //! Step 1 - the account must be a platform user
        log.info("[removePlatformUser] Step 1: Account {} is removing platform user {}", removedByDocsId,
                userAccountDocsId);
        // TODO: read user account
        UserAccount account = accounts.findById(userAccountDocsId).orElse(null);
        if (account == null || !Boolean.TRUE.equals(account.getPlatformUser())) {
            throw ApiException.notFound("PLATFORM_USER_NOT_FOUND",
                    "There is no platform user with this id.");
        }

        //! Step 2 - never the last ACTIVE platform user
        // TODO: read user accounts
        List<UserAccount> platformUsers = accounts.findByPlatformUserTrueOrderByPlatformUserSinceAsc();
        long othersActive = platformUsers.stream()
                .filter(other -> !other.getId().equals(account.getId()))
                .filter(other -> other.getStatus() == UserAccountStatus.ACTIVE)
                .count();
        if (othersActive == 0) {
            throw ApiException.conflict("LAST_PLATFORM_USER",
                    "This is the last active platform user, so it cannot be removed. Add another "
                            + "platform user first.");
        }

        //! Step 3 - take the flag away
        account.setPlatformUser(false);
        account.setPlatformUserSince(null);
        account.setPlatformUserAddedByDocsId(null);
        // TODO: update user account
        accounts.save(account);
        log.info("[removePlatformUser] Step 3: Account {} is no longer a platform user", account.getId());

        //! Step 4 - tell them by email. Always the LAST thing: an email cannot be taken back.
        if (account.getNormalizedEmail() != null) {
            emails.send(account.getNormalizedEmail(), "You are no longer an Orbit Sphere platform user",
                    "Your account can no longer use the platform pages. You can still sign in.\n\n"
                            + "If you did not expect this, contact support.");
        }
    }
}
