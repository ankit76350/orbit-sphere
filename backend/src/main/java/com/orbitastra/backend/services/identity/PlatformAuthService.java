package com.orbitastra.backend.services.identity;

import java.time.Instant;
import java.util.List;

import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.orbitastra.backend.common.error.exception.ApiException;
import com.orbitastra.backend.common.mail.EmailSender;
import com.orbitastra.backend.common.text.TextHelper;
import com.orbitastra.backend.dto.identity.platform.response.PlatformMeResponse;
import com.orbitastra.backend.dto.identity.platform.request.AddPlatformUserRequest;
import com.orbitastra.backend.dto.identity.platform.response.AddPlatformUserResponse;
import com.orbitastra.backend.dto.identity.platform.response.PlatformUserResponse;
import com.orbitastra.backend.models.identity.AuthSession;
import com.orbitastra.backend.models.identity.OneTimeCode;
import com.orbitastra.backend.models.identity.UserAccount;
import com.orbitastra.backend.models.identity.enums.OneTimeCodePurpose;
import com.orbitastra.backend.models.identity.enums.UserAccountStatus;
import com.orbitastra.backend.repositories.identity.authsession.AuthSessionRepository;
import com.orbitastra.backend.repositories.identity.onetimecode.OneTimeCodeRepository;
import com.orbitastra.backend.repositories.identity.useraccount.UserAccountRepository;
import com.orbitastra.backend.services.identity.utils.AuthServiceUtils;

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
                account.getPlatformUserSince());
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
        String passwordLine = emails.isEnabled()
                ? request.password()
                : "(not written to the log: the admin gives it to you)";
        boolean sent = emails.send(email, "You are now an Orbit Sphere platform user",
                "Hello " + saved.getFullName() + ",\n\n"
                        + "You have been added as an Orbit Sphere platform user.\n\n"
                        + "Your email: " + email + "\n"
                        + "Your password: " + passwordLine + "\n"
                        + "Your code is " + code + "\n\n"
                        + "Enter your email, this code and this password to verify your email. The code "
                        + "works for " + minutes + " minutes; if it runs out, ask for a new one with "
                        + "'Send a new code'. Then choose a new password of your own.\n\n"
                        + "If you did not expect this, contact support.");
        log.info("[addPlatformUser] Step 5: Email for account {} {}", saved.getId(), sent ? "sent" : "not sent");

        String nextStep;
        if (sent) {
            nextStep = "We emailed " + email + " their password and a 6-digit code. The code works for "
                    + minutes + " minutes. After they verify their email, they must choose a new password.";
        } else if (emails.isEnabled()) {
            nextStep = "The platform user is saved, but we could not send the email. Give them the "
                    + "password yourself; they can ask for a new code with 'Send a new code'.";
        } else {
            nextStep = "Email is switched off on this server, so nothing was sent. The 6-digit code is in "
                    + "the server log; the password is not. Give them the password yourself.";
        }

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
