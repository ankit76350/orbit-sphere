package com.orbitastra.backend.repositories.identity.authsession;

import java.util.List;
import java.util.Optional;

import org.springframework.data.mongodb.repository.MongoRepository;

import com.orbitastra.backend.models.identity.AuthSession;

/** Reads and writes signed-in devices. */
public interface AuthSessionRepository extends MongoRepository<AuthSession, String> {

    /**
     * The session a refresh token belongs to. Only the hash is saved, so the caller hashes first.
     * Unique, by the session_refresh_token_uniq index.
     */
    Optional<AuthSession> findByRefreshTokenHash(String refreshTokenHash);

    /** Every device an account is still signed in on. Uses the account_session_active_idx index. */
    List<AuthSession> findByUserAccountDocsIdAndActiveTrue(String userAccountDocsId);

    /** The open sessions that have one membership open. Ended when that membership is suspended or ended (#16). */
    List<AuthSession> findBySchoolMembershipDocsIdAndActiveTrue(String schoolMembershipDocsId);
}
