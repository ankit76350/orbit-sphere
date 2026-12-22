package com.orbitastra.backend.repositories.identity.authsession;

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
}
