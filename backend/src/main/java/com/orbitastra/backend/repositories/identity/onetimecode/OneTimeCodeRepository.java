package com.orbitastra.backend.repositories.identity.onetimecode;

import java.util.List;
import java.util.Optional;

import org.springframework.data.mongodb.repository.MongoRepository;

import com.orbitastra.backend.models.identity.OneTimeCode;
import com.orbitastra.backend.models.identity.enums.OneTimeCodePurpose;

/** Reads and writes the 6-digit codes that are waiting to be used. */
public interface OneTimeCodeRepository extends MongoRepository<OneTimeCode, String> {

    /**
     * The waiting code of one account, for one purpose.
     *
     * <p><b>Not for INVITE.</b> An account can have one invite per school, so an invite is looked up
     * by its membership as well.
     */
    Optional<OneTimeCode> findByUserAccountDocsIdAndPurpose(
            String userAccountDocsId, OneTimeCodePurpose purpose);

    /** The waiting invite code of one account for one membership: an account can have one per school. */
    Optional<OneTimeCode> findByUserAccountDocsIdAndPurposeAndSchoolMembershipDocsId(
            String userAccountDocsId, OneTimeCodePurpose purpose, String schoolMembershipDocsId);

    /** Every waiting code of one account for one purpose. For INVITE: one per school that invited them. */
    List<OneTimeCode> findAllByUserAccountDocsIdAndPurpose(String userAccountDocsId, OneTimeCodePurpose purpose);
}
