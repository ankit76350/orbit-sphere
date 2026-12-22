package com.orbitastra.backend.repositories.identity.schoolmembership;

import java.util.List;

import org.springframework.data.mongodb.repository.MongoRepository;

import com.orbitastra.backend.models.identity.SchoolMembership;

/** Reads and writes who a login is in each school. */
public interface SchoolMembershipRepository extends MongoRepository<SchoolMembership, String> {

    /**
     * Every school one login belongs to, in any status.
     *
     * <p><b>Not scoped by school, on purpose.</b> This answers "which schools is this person in", which
     * only the person themself asks, about themself.
     */
    List<SchoolMembership> findByUserAccountDocsId(String userAccountDocsId);
}
