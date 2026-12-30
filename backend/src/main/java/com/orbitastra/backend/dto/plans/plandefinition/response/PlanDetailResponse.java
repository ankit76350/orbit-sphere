package com.orbitastra.backend.dto.plans.plandefinition.response;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

import com.orbitastra.backend.models.plans.PlanDefinition;
import com.orbitastra.backend.models.plans.enums.BillingCycle;
import com.orbitastra.backend.models.plans.enums.PlanStatus;
import com.orbitastra.backend.models.common.enums.CurrencyCode;

/**
 * One plan in full, features included. Endpoint #10.
 *
 * <p><b>Not {@link PlanResponse}, which the writes use.</b> That record carries a
 * {@code nextStep} — a sentence about what just happened and what to do next — and a read did not
 * make anything happen. It also reports only a {@code featureCount}, which is right for a price
 * change and wrong here: this endpoint exists to show the features.
 *
 * <p>So this is the whole document as a caller should see it, and nothing about a transition.
 *
 * <p>{@code schoolsOnThisPlan} is not in the endpoint's field list, and is here because it is
 * the question somebody opening one plan actually has: <i>can this be retired, or is
 * somebody on it?</i>
 */
public record PlanDetailResponse(
        String planId,
        String planCode,
        String name,
        String description,
        PlanStatus status,
        BillingCycle billingCycle,
        BigDecimal listPrice,
        CurrencyCode currencyCode,
        Long maxStudents,
        Long maxUsers,
        Boolean publiclyAvailable,
        boolean sellable,
        Instant effectiveFrom,
        Instant effectiveUntil,
        int featureCount,
        List<PlanFeatureResponse> features,
        long schoolsOnThisPlan,
        Instant createdAt,
        Instant updatedAt,
        String note) {

    public static PlanDetailResponse fromPlan(PlanDefinition plan, long schoolsOnThisPlan,
            String note) {

        List<PlanFeatureResponse> features = plan.getFeatures() == null ? List.of()
                : plan.getFeatures().stream().map(PlanFeatureResponse::fromFeature).toList();

        return new PlanDetailResponse(
                plan.getId(),
                plan.getPlanCode(),
                plan.getName(),
                plan.getDescription(),
                plan.getStatus(),
                plan.getBillingCycle(),
                plan.getListPrice(),
                plan.getCurrencyCode(),
                plan.getMaxStudents(),
                plan.getMaxUsers(),
                plan.getPubliclyAvailable(),
                PlanResponse.isSellable(plan),
                plan.getEffectiveFrom(),
                plan.getEffectiveUntil(),
                features.size(),
                features,
                schoolsOnThisPlan,
                plan.getCreatedAt(),
                plan.getUpdatedAt(),
                note);
    }
}
