package com.orbitastra.backend.repositories.plans.plandefinition;

import java.util.Optional;

import org.springframework.data.mongodb.repository.MongoRepository;

import com.orbitastra.backend.models.plans.PlanDefinition;

/**
 * The plan catalogue. <b>Not school-scoped</b> — a PlanDefinition is platform configuration
 * shared by every tenant, and it is the only document in this module with no {@code schoolId}.
 *
 * <p>Every lookup is by {@code planCode}, because that is the plan's business identity: one
 * code, one document, one price. A plan that needs a new price is a new plan with a new code.
 * There is a unique index on the code.
 */
public interface PlanDefinitionRepository
        extends MongoRepository<PlanDefinition, String>, PlanDefinitionRepositoryCustom {

    Optional<PlanDefinition> findByPlanCode(String planCode);

    boolean existsByPlanCode(String planCode);
}
