package com.orbitastra.backend.repositories.finance.feehead;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

import org.springframework.data.mongodb.repository.MongoRepository;

import com.orbitastra.backend.models.finance.config.FeeHead;

/**
 * The things a school charges for, in {@code fee_heads}.
 *
 * <p>Every query carries {@code schoolId}. A head code is unique only inside one school, so a
 * lookup by code alone could find another school's head.
 */
public interface FeeHeadRepository extends MongoRepository<FeeHead, String>, FeeHeadRepositoryCustom {

    /** Whether this school already uses a head code. Asked before an insert. */
    boolean existsBySchoolIdAndHeadCode(String schoolId, String headCode);

    /** One fee head of this school, by its document id. */
    Optional<FeeHead> findByIdAndSchoolId(String id, String schoolId);

    /** The heads of this school with these ids, in one read. A fee structure's lines point at several (#5). */
    List<FeeHead> findBySchoolIdAndIdIn(String schoolId, Collection<String> ids);
}
