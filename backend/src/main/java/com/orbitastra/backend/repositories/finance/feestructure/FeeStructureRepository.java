package com.orbitastra.backend.repositories.finance.feestructure;

import java.util.Optional;

import org.springframework.data.mongodb.repository.MongoRepository;

import com.orbitastra.backend.models.finance.config.FeeStructure;

/**
 * What one class pays in one year, in {@code fee_structures}.
 *
 * <p>Every query carries {@code schoolId} and the year. A structure code is unique only inside
 * one school's year, so a lookup by code alone could find another school's plan, or last year's.
 */
public interface FeeStructureRepository extends MongoRepository<FeeStructure, String>, FeeStructureRepositoryCustom {

    /** Whether this school's year already uses a structure code. Asked before an insert. */
    boolean existsBySchoolIdAndAcademicYearAndStructureCode(String schoolId, String academicYear, String structureCode);

    /** One fee structure of this school's year, by its document id. */
    Optional<FeeStructure> findByIdAndSchoolIdAndAcademicYear(String id, String schoolId, String academicYear);
}
