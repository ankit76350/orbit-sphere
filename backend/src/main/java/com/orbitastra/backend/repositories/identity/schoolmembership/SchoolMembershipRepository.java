package com.orbitastra.backend.repositories.identity.schoolmembership;

import java.util.List;
import java.util.Optional;

import org.springframework.data.mongodb.repository.MongoRepository;

import com.orbitastra.backend.models.identity.SchoolMembership;
import com.orbitastra.backend.models.identity.enums.PersonType;

/** Reads and writes who a login is in each school. */
public interface SchoolMembershipRepository extends MongoRepository<SchoolMembership, String>,
        SchoolMembershipRepositoryCustom {

    /**
     * Every school one login belongs to, in any status.
     *
     * <p><b>Not scoped by school, on purpose.</b> This answers "which schools is this person in", which
     * only the person themself asks, about themself.
     */
    List<SchoolMembership> findByUserAccountDocsId(String userAccountDocsId);

    /**
     * The login of one staff member, guardian or student of a school, if they have one. The
     * school_membership_person_uniq index keeps it to at most one.
     */
    Optional<SchoolMembership> findBySchoolIdAndPersonTypeAndPersonDocsId(
            String schoolId, PersonType personType, String personDocsId);
}
