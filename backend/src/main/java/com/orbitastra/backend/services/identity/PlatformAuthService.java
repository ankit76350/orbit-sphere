package com.orbitastra.backend.services.identity;

import java.time.Instant;

import org.springframework.stereotype.Service;

import com.orbitastra.backend.common.error.exception.ApiException;
import com.orbitastra.backend.dto.identity.auth.response.PlatformMeResponse;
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
}
