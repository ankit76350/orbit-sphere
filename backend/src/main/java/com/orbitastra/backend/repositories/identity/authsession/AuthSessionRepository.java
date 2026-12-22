package com.orbitastra.backend.repositories.identity.authsession;

import org.springframework.data.mongodb.repository.MongoRepository;

import com.orbitastra.backend.models.identity.AuthSession;

/** Reads and writes signed-in devices. */
public interface AuthSessionRepository extends MongoRepository<AuthSession, String> {
}
