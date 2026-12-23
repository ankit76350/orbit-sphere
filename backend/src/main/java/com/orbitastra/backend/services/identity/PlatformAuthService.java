package com.orbitastra.backend.services.identity;

import java.time.Instant;

import org.springframework.stereotype.Service;

import com.orbitastra.backend.common.error.exception.ApiException;
import com.orbitastra.backend.common.mail.EmailSender;
import com.orbitastra.backend.common.text.TextHelper;
import com.orbitastra.backend.common.time.Dates;
import com.orbitastra.backend.dto.identity.auth.response.PlatformMeResponse;
import com.orbitastra.backend.dto.identity.platformuser.request.AddPlatformUserRequest;
import com.orbitastra.backend.dto.identity.platformuser.response.PlatformUserResponse;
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
                saved.getPlatformUserSince(), saved.getPlatformUserAddedByDocsId());
    }
}
