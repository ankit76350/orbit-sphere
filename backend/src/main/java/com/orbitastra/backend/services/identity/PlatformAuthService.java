package com.orbitastra.backend.services.identity;

import java.time.Instant;
import java.util.List;

import org.springframework.stereotype.Service;

import com.orbitastra.backend.common.error.exception.ApiException;
import com.orbitastra.backend.common.mail.EmailSender;
import com.orbitastra.backend.common.text.TextHelper;
import com.orbitastra.backend.common.time.Dates;
import com.orbitastra.backend.dto.identity.platform.response.PlatformMeResponse;
import com.orbitastra.backend.dto.identity.platform.request.AddPlatformUserRequest;
import com.orbitastra.backend.dto.identity.platform.response.PlatformUserResponse;
import com.orbitastra.backend.models.identity.AuthSession;
import com.orbitastra.backend.models.identity.UserAccount;
import com.orbitastra.backend.models.identity.enums.UserAccountStatus;
import com.orbitastra.backend.repositories.identity.authsession.AuthSessionRepository;
import com.orbitastra.backend.repositories.identity.useraccount.UserAccountRepository;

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
    private final EmailSender emails;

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
     * Endpoint #19 — make an existing account a platform user. The platform guard has already checked
     * that the caller is a platform user, before this runs.
     *
     * <p>The person signs up and proves their email first (#1, #2), so only an ACTIVE account can be
     * added. Nobody gets a new login or a password from here.
     *
     * @param addedByDocsId the platform user doing it, from the idtoken
     */
    public PlatformUserResponse addPlatformUser(String addedByDocsId, AddPlatformUserRequest request) {

        //! Step 1 - find the account
        String email = TextHelper.lowercaseOrNull(request.emailAddress());
        log.info("[addPlatformUser] Step 1: Account {} is adding a platform user", addedByDocsId);
        // TODO: read user account
        UserAccount account = accounts.findByNormalizedEmail(email)
                .orElseThrow(() -> ApiException.notFound("ACCOUNT_NOT_FOUND",
                        "No account uses this email. Ask them to sign up and verify their email first, "
                                + "then try again."));

        //! Step 2 - only an ACTIVE account, and not one that already is
        if (account.getStatus() == UserAccountStatus.PENDING_VERIFICATION) {
            throw ApiException.conflict("ACCOUNT_NOT_ACTIVE",
                    "This account has not verified its email yet. Ask them to finish signing up, "
                            + "then try again.");
        }
        if (account.getStatus() != UserAccountStatus.ACTIVE) {
            throw ApiException.conflict("ACCOUNT_NOT_ACTIVE",
                    "This account is " + account.getStatus() + ", so it cannot be made a platform user.");
        }
        if (Boolean.TRUE.equals(account.getPlatformUser())) {
            throw ApiException.conflict("ALREADY_PLATFORM_USER",
                    "This account is already a platform user, since "
                            + Dates.readable(account.getPlatformUserSince()) + ".");
        }

        //! Step 3 - make them a platform user
        account.setPlatformUser(true);
        account.setPlatformUserSince(Instant.now());
        account.setPlatformUserAddedByDocsId(addedByDocsId);
        // TODO: update user account
        UserAccount saved = accounts.save(account);
        log.info("[addPlatformUser] Step 3: Account {} is now a platform user", saved.getId());

        //! Step 4 - tell them by email. Always the LAST thing: an email cannot be taken back.
        emails.send(saved.getNormalizedEmail(), "You are now an Orbit Sphere platform user",
                "Your account can now use the platform pages: plans, schools and subscriptions.\n\n"
                        + "If you did not expect this, contact support.");

        return new PlatformUserResponse(saved.getId(), saved.getFullName(), saved.getNormalizedEmail(),
                saved.getPlatformUserSince(), saved.getPlatformUserAddedByDocsId(), saved.getStatus());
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
