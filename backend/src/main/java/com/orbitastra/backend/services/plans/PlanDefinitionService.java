package com.orbitastra.backend.services.plans;

import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.orbitastra.backend.common.web.PageResponse;
import com.orbitastra.backend.common.error.exception.ApiException;
import com.orbitastra.backend.common.time.Dates;
import com.orbitastra.backend.dto.plans.plandefinition.request.PlanCreateRequest;
import com.orbitastra.backend.dto.plans.plandefinition.response.PlanDetailResponse;
import com.orbitastra.backend.dto.plans.plandefinition.request.PlanDraftUpdateRequest;
import com.orbitastra.backend.dto.plans.plandefinition.request.PlanAvailabilityRequest;
import com.orbitastra.backend.dto.plans.plandefinition.response.PlanFeatureListResponse;
import com.orbitastra.backend.dto.plans.plandefinition.request.PlanFeatureRequest;
import com.orbitastra.backend.dto.plans.plandefinition.request.PlanPublishRequest;
import com.orbitastra.backend.dto.plans.plandefinition.response.PlanResponse;
import com.orbitastra.backend.dto.plans.plandefinition.request.PlanSearchRequest;
import com.orbitastra.backend.dto.plans.plandefinition.response.PlanSummaryResponse;
import com.orbitastra.backend.models.plans.PlanDefinition;
import com.orbitastra.backend.models.plans.embedded.PlanFeature;
import com.orbitastra.backend.models.plans.enums.FeatureCode;
import com.orbitastra.backend.models.plans.enums.PlanStatus;
import com.orbitastra.backend.repositories.plans.plandefinition.PlanDefinitionRepository;
import com.orbitastra.backend.repositories.plans.schoolsubscription.SchoolSubscriptionRepository;
import com.orbitastra.backend.common.text.TextHelper;
import com.orbitastra.backend.services.plans.helper.PlansHelper;
import com.orbitastra.backend.services.plans.utils.PlanDefinitionServiceUtils;

import lombok.RequiredArgsConstructor;

/**
 * Plan definitions — what we sell, at what price, with what limits. Endpoints #1 to #7.
 *
 * <p><b>Platform surface only.</b> A {@code PlanDefinition} has no {@code schoolId}: it is
 * configuration shared by every tenant, and it is the one document in this module that is not
 * school-owned. No school may create, price or publish a plan, so none of these endpoints exists
 * on the school surface.
 *
 * <p><b>This is not the student fee module.</b> {@code models/finance} is money a parent pays a
 * school; this is money a school pays the platform. Nothing here may touch a {@code FeeInvoice}.
 *
 * <h2>The rule the whole group is shaped around</h2>
 *
 * <p>A plan is <b>immutable once published</b>. A draft can be edited freely; the moment
 * it goes on sale a school can be on it, and changing the price of a plan somebody already
 * bought would change what they agreed to pay without anybody agreeing to it. So #2 refuses to
 * edit a published plan; a new price is a new plan with a new code (#1), and the name may be
 * the same. There is no version number — one code, one document, since 2026-12-27.
 *
 * <p>That is why a plan starts as {@code DRAFT} rather than being created ready to sell.
 */
@Service
@RequiredArgsConstructor
public class PlanDefinitionService {

    /**
     * #8's default order, and its tiebreaker under whatever a caller asks for.
     *
     * <p>By code. {@code planCode} is unique, so ending every sort in it makes the order total,
     * which is what keeps pagination stable.
     */
    private static final Sort PLAN_DEFINITION_ORDER = Sort.by(Sort.Order.asc("planCode"));

    /**
     * What #8 may sort on, and what each name means on the document.
     *
     * <p>Keyed lowercase so {@code sort=CreatedAt} works, and an allow-list rather than a
     * pass-through so a caller cannot order by an unindexed field.
     */
    private static final Map<String, String> SORTABLE_PLAN_FIELDS = new LinkedHashMap<>();

    static {
        SORTABLE_PLAN_FIELDS.put("name", "name");
        SORTABLE_PLAN_FIELDS.put("plancode", "planCode");
        SORTABLE_PLAN_FIELDS.put("status", "status");
        SORTABLE_PLAN_FIELDS.put("listprice", "listPrice");
        SORTABLE_PLAN_FIELDS.put("createdat", "createdAt");
        SORTABLE_PLAN_FIELDS.put("updatedat", "updatedAt");
    }

    /** The same names spelled as they should be typed, for the error message. */
    private static final String SORTABLE_PLAN_FIELD_NAMES =
            "name, planCode, status, listPrice, createdAt, updatedAt";

    private final PlanDefinitionRepository plans;
    private final SchoolSubscriptionRepository subscriptions;
    private final PlansHelper helper;
    private final PlanDefinitionServiceUtils utils;
    //! Endpoint 1 — create a draft plan -----------------------------------------------

        /**
         * Creates a new plan as a draft.
     *
         * <p>The plan starts as {@code DRAFT} and cannot be purchased yet.
     *
         * <p>The plan code must be unique. The same code cannot be used for another plan because the
         * code is the plan's permanent identity.
     *
         * <p>The code is optional. If not provided, it is created from the name. For example,
         * {@code Premium Plus} becomes {@code PREMIUM_PLUS}.
     *
         * <p>The new plan starts with no features. Use #3 to add features.
     *
         * <p>Endpoint: {@code POST /platform/plans/drafts}
         */
    @Transactional


    public PlanResponse createDraft(PlanCreateRequest request) {
        //! step 1 - normalize and check everything the caller sent
        // Normally nothing was sent, and the code comes from the name.
        String planCode = helper.resolvePlanCode(request.planCode(), request.name());
        String currencyCode = helper.validateCurrencyCode(request.currencyCode());
        var listPrice = helper.validatePrice("listPrice", request.listPrice());
        helper.validateLimit("maxStudents", request.maxStudents());
        helper.validateLimit("maxUsers", request.maxUsers());
        helper.validateSellingWindow(request.effectiveFrom(), request.effectiveUntil());

        //! step 2 - the code has to be free
        // TODO: check plan code exists
        if (plans.existsByPlanCode(planCode)) {
            throw ApiException.conflict("PLAN_CODE_TAKEN",
                    "A plan with the code '" + planCode + "' already exists. Pick a different "
                            + "code; the name may be the same as another plan's.");
        }

        //! step 3 - build the draft. Status and availability are ours to set, not the
        //! caller's: a plan that could be created ACTIVE would be on sale before it was priced.
        PlanDefinition plan = PlanDefinition.builder()
                .planCode(planCode)
                .name(request.name().trim())
                .description(TextHelper.blankToNull(request.description()))
                .status(PlanStatus.DRAFT)
                .billingCycle(request.billingCycle())
                .listPrice(listPrice)
                .currencyCode(currencyCode)
                .maxStudents(request.maxStudents())
                .maxUsers(request.maxUsers())
                .effectiveFrom(request.effectiveFrom())
                .effectiveUntil(request.effectiveUntil())
                .publiclyAvailable(false)
                .features(new ArrayList<>())
                .build();

        //! step 4 - save
        // TODO: insert plan
        PlanDefinition savedPlan = plans.save(plan);

        return PlanResponse.fromPlan(savedPlan,
                "Draft created. Nobody can buy it yet: set its features, then publish it. "
                        + "While it is a DRAFT everything about it can still be changed.");
    }
    //! Endpoint 2 — edit a draft ------------------------------------------------------

        /**
         * Updates the details of a draft plan.
     *
         * <p>Published plans cannot be changed. This prevents changing the price or details for schools
         * that are already using the plan.
     *
         * <p>Retired plans also cannot be changed because schools may still be using them.
     *
         * <p>Only the fields provided are updated. A {@code null} value keeps the existing value, while
         * {@code ""} clears the description.
     *
         * <p>The start and end dates are updated together.
         */
    @Transactional


    public PlanResponse updateDraft(String code, PlanDraftUpdateRequest request) {
        //! step 1 - refuse a request that asks for nothing. Before the lookup, because a 404 for
        //! an empty PATCH would send the caller looking for the wrong problem.
        if (request.isEmpty()) {
            throw ApiException.badRequest("NOTHING_TO_UPDATE",
                    "Send at least one of name, description, billingCycle, listPrice, "
                            + "currencyCode, maxStudents, maxUsers or sellingWindow.");
        }

        //! step 2 - find the plan, or 404
        PlanDefinition plan = utils.loadPlan(code);

        //! step 3 - only a draft may be edited
        utils.requireDraft(plan, "cannot be edited");

        //! step 4 - apply only what was sent
        if (request.name() != null) {
            String name = request.name().trim();
            if (name.isEmpty()) {
                throw ApiException.badRequest("PLAN_NAME_REQUIRED",
                        "A plan name cannot be removed. Send a new one, or omit the field.");
            }
            plan.setName(name);
        }
        if (request.description() != null) {
            plan.setDescription(TextHelper.blankToNull(request.description()));
        }
        if (request.billingCycle() != null) {
            plan.setBillingCycle(request.billingCycle());
        }
        if (request.listPrice() != null) {
            plan.setListPrice(helper.validatePrice("listPrice", request.listPrice()));
        }
        if (request.currencyCode() != null) {
            plan.setCurrencyCode(helper.validateCurrencyCode(request.currencyCode()));
        }
        if (request.maxStudents() != null) {
            helper.validateLimit("maxStudents", request.maxStudents());
            plan.setMaxStudents(request.maxStudents());
        }
        if (request.maxUsers() != null) {
            helper.validateLimit("maxUsers", request.maxUsers());
            plan.setMaxUsers(request.maxUsers());
        }

        //! step 5 - the window, replaced whole when it was mentioned at all
        if (request.sellingWindow() != null) {
            Instant from = request.sellingWindow().effectiveFrom();
            Instant until = request.sellingWindow().effectiveUntil();
            helper.validateSellingWindow(from, until);
            plan.setEffectiveFrom(from);
            plan.setEffectiveUntil(until);
        }

        //! step 6 - save
        // TODO: update plan
        PlanDefinition savedPlan = plans.save(plan);

        return PlanResponse.fromPlan(savedPlan,
                "Draft updated. It is still a DRAFT, so nobody can buy it and everything about "
                        + "it can still be changed. Publish it when the price is settled.");
    }
    //! Endpoint 3 — set a draft's features --------------------------------------------

    /**
     * #3 — replaces the whole feature list of a draft.
     *
     * <p><b>The whole list, not one feature at a time.</b> A feature list is priced as a set:
     * "2000 students and the AI reports for a given figure" is one offer, and there is no moment
     * at which half of it is a plan. Endpoints that added and removed a single feature access would
     * make that half-state reachable and ordinary, and the plan would sit there priced for a set
     * of features it no longer has.
     *
     * <p>Sending {@code []} empties the list. That is the honest way to clear it, and it is why
     * there is no separate delete.
     *
     * <p><b>Only a draft.</b> Features are what the plan entitles a school to; changing them on
     * a published plan would silently change what somebody already bought. Same refusal as #2.
     */
    @Transactional


    public PlanFeatureListResponse replaceFeatures(String code,
            List<PlanFeatureRequest> requests) {

        //! step 1 - find the plan, or 404
        PlanDefinition plan = utils.loadPlan(code);

        //! step 2 - only a draft may be changed
        utils.requireDraft(plan, "its features cannot be changed");

        //! step 3 - check every feature, and refuse the same code twice
        List<PlanFeatureRequest> incoming = requests == null ? List.of() : requests;
        Set<FeatureCode> seen = new LinkedHashSet<>();
        List<PlanFeature> replacement = new ArrayList<>();

        for (PlanFeatureRequest one : incoming) {
            if (!seen.add(one.featureCode())) {
                // Two rows for one code is not a bigger feature access, it is a question: which of
                // the two limits applies? Nothing downstream could answer it.
                throw ApiException.badRequest("DUPLICATE_FEATURE",
                        "'" + one.featureCode() + "' appears more than once. Each feature can "
                                + "only be listed once, with one limit.");
            }

            helper.validateFeature(one.featureCode(), one.enabled(), one.usageLimit());
            replacement.add(one.toFeature());
        }

        //! step 4 - swap the whole list and save
        int before = plan.getFeatures() == null ? 0 : plan.getFeatures().size();
        plan.setFeatures(replacement);

        // TODO: update plan
        PlanDefinition savedPlan = plans.save(plan);

        return PlanFeatureListResponse.fromPlan(savedPlan,
                "Replaced the feature list: " + before + " out, " + replacement.size()
                        + " in. Still a DRAFT, so it can be replaced again before publishing.");
    }
    //! Endpoint 4 — publish a draft ---------------------------------------------------

    /**
     * #4 — turns a draft into a plan schools can buy.
     *
     * <p><b>A one-way door.</b> From here the version can never be edited again: #2 and #3 both
     * refuse anything that is not a draft, and there is no unpublish. A school can be on it from
     * the moment it goes live, and changing what they bought after they bought it is the thing
     * this whole group is arranged to prevent. A new price means #5 — a new version — and the
     * schools on this one stay exactly where they are.
     *
     * <p>Because it cannot be undone, it is <b>checked rather than trusted</b>: a plan with no
     * features would take a school's money and grant nothing, and a plan whose selling window
     * has already closed could never be bought at all. Both are refused here rather than
     * discovered by a school.
     *
     * <p><b>Publishing does not put it on the public list.</b> That is #7. A published plan is
     * real and sellable in a quote; whether it appears on the pricing page is a separate
     * decision, so the two are separate endpoints.
     */
    @Transactional


    public PlanResponse publish(String code, PlanPublishRequest request) {
        PlanPublishRequest asked = request == null ? PlanPublishRequest.empty() : request;
        //! step 1 - find the plan, or 404
        PlanDefinition plan = utils.loadPlan(code);

        //! step 2 - only a draft can be published. Refused rather than answered 200, because
        //! "it was already published" and "you just published it" are different facts and a
        //! caller who cannot tell them apart will assume the wrong one.
        if (plan.getStatus() == PlanStatus.ACTIVE) {
            throw ApiException.conflict("PLAN_ALREADY_PUBLISHED",
                    "'" + plan.getPlanCode() + "' is already published. To change it, make a "
                            + "new plan with a new code.");
        }

        utils.requireDraft(plan, "cannot be published");

        //! step 3 - a plan with nothing in it is not a plan
        if (plan.getFeatures() == null || plan.getFeatures().isEmpty()) {
            throw ApiException.conflict("PLAN_HAS_NO_FEATURES",
                    "'" + plan.getPlanCode() + "' has no features, so a school buying it would "
                            + "get nothing. Set its features first.");
        }

        //! step 4 - and neither is one that can never be sold
        Instant now = Instant.now();

        //! step 4 - the selling window is decided here, not inherited from the draft
        //!
        //! Both absences mean something definite: no effectiveFrom means now, no effectiveUntil
        //! means never. Set BEFORE the checks below, so they test what is about to be published
        //! rather than what the draft happened to be holding. Publishing is a one-way door, so
        //! this is the last chance anybody has to get the window right.
        plan.setEffectiveFrom(asked.effectiveFrom() == null ? now : asked.effectiveFrom());
        plan.setEffectiveUntil(asked.effectiveUntil());

        if (plan.getEffectiveUntil() != null && !plan.getEffectiveUntil().isAfter(now)) {
            throw ApiException.conflict("PLAN_WINDOW_ALREADY_CLOSED",
                    "'" + plan.getPlanCode() + "' stops being sold on "
                            + Dates.readable(plan.getEffectiveUntil())
                            + ", which has passed. Change or clear the selling window before "
                            + "publishing.");
        }

        //! step 5 - go live. An effectiveFrom already set is kept, so a launch date chosen while
        //! it was a draft still stands; an empty one means "from now".
        //! step 5 - and it cannot close before it opens
        helper.validateSellingWindow(plan.getEffectiveFrom(), plan.getEffectiveUntil());

        boolean scheduled = plan.getEffectiveFrom().isAfter(now);
        plan.setStatus(PlanStatus.ACTIVE);

        // TODO: update plan
        PlanDefinition savedPlan = plans.save(plan);

        //! step 6 - say plainly what just became true, and what has not
        String window = savedPlan.getEffectiveUntil() == null
                ? "It has no end date, so it sells until somebody retires it. "
                : "It stops being sold on " + Dates.readable(savedPlan.getEffectiveUntil())
                        + ". ";

        String nextStep = "Published, and now permanent: this plan can never be edited again. "
                + window
                + (scheduled
                        ? "It goes on sale on " + Dates.readable(savedPlan.getEffectiveFrom())
                                + ". "
                        : "")
                + (Boolean.TRUE.equals(savedPlan.getPubliclyAvailable())
                        ? "It is on the public list."
                        : "It is NOT on the public list yet — it can only be offered privately "
                                + "in a quote until that is turned on.")
                + " To change the price, make a new plan with a new code; the name can stay the same.";

        return PlanResponse.fromPlan(savedPlan, nextStep);
    }
    //! Endpoint 6 — retire a plan -----------------------------------------------------

        /**
         * #6 — retires a plan, so no new school can be put on it.
     *
         * <p>Existing schools keep their plan, price, and features.
         * This does not cancel subscriptions.
     *
         * <p>Draft plans can also be retired. No data is deleted.
     *
         * <p>{@code publiclyAvailable} is managed by #7.
         */
    @Transactional


    public PlanResponse retire(String code) {
        //! step 1 - find the plan, or 404
        PlanDefinition plan = utils.loadPlan(code);

        //! step 2 - retiring is terminal, so saying "already retired" matters. There is no way
        //! back: no endpoint returns a plan to DRAFT or ACTIVE.
        if (plan.getStatus() == PlanStatus.RETIRED) {
            throw ApiException.conflict("PLAN_ALREADY_RETIRED",
                    "'" + plan.getPlanCode() + "' is already retired.");
        }

        //! step 3 - remember what it was, because the two cases read differently
        boolean wasNeverSold = plan.getStatus() == PlanStatus.DRAFT;

        //! step 4 - record when it stopped being sold. A date already in the past is kept: it
        //! stopped then, and moving it forward would rewrite that.
        Instant now = Instant.now();
        if (plan.getEffectiveUntil() == null || plan.getEffectiveUntil().isAfter(now)) {
            plan.setEffectiveUntil(now);
        }
        plan.setStatus(PlanStatus.RETIRED);

        // TODO: update plan
        PlanDefinition savedPlan = plans.save(plan);

        return PlanResponse.fromPlan(savedPlan, wasNeverSold
                ? "Withdrawn. It was still a draft, so it was never sold to anybody and nothing "
                        + "else is affected. Its plan code stays taken."
                : "Retired, and no longer on the menu: no school can pick it from here. Schools "
                        + "ALREADY on it keep it, at the price and features they were sold, and "
                        + "nothing about their subscription has changed.");
    }
    //! Endpoint 7 — list it publicly, or not ------------------------------------------

    /**
     * #7 — says whether a plan shows on the public list.
     *
     * <p>The difference between a plan a school can find and pick for itself, and one that only
     * exists in a quote somebody sends them. A bespoke price for one large trust is a real plan —
     * published, sellable, and deliberately not on the pricing page.
     *
     * <p><b>It is a switch, so it is idempotent.</b> Setting it to what it already is comes back
     * {@code 200} saying so. That is the opposite of #4 and #6, and the reason is that those two
     * are one-way doors: nothing undoes a publish or a retire, so "it was already done" is a fact
     * the caller needs. This can be turned off again in one call, so a repeat costs nothing and
     * refusing it would only invite the caller to read first and then race.
     *
     * <p><b>On its own it makes nothing buyable.</b> A plan is sellable when it is {@code ACTIVE}
     * <i>and</i> public <i>and</i> inside its selling window — three separate facts. This
     * endpoint owns one of them, so the response says which of the others are still missing
     * rather than leaving somebody to wonder why a public plan is not on sale.
     *
     * <p><b>A retired plan cannot be listed.</b> Nobody can buy it, so advertising it would put
     * something on the pricing page that every attempt to purchase would refuse. Only that
     * direction is refused — taking a retired plan <i>off</i> the list is tidying up, and there
     * is no reason to stop somebody doing it.
     */
    @Transactional


    public PlanResponse setAvailability(String code, PlanAvailabilityRequest request) {

        //! step 1 - find the plan, or 404
        PlanDefinition plan = utils.loadPlan(code);

        boolean wanted = request.publiclyAvailable();

        //! step 2 - a retired plan is not something to advertise. Only the "on" direction is
        //! refused: taking a retired plan off the list is tidying up, and never wrong.
        if (wanted && plan.getStatus() == PlanStatus.RETIRED) {
            throw ApiException.conflict("PLAN_RETIRED",
                    "'" + plan.getPlanCode() + "' is retired, so nobody can buy it. Listing it "
                            + "publicly would advertise a plan every purchase would refuse.");
        }

        //! step 3 - nothing to do if it is already that way. A switch, not a door.
        if (Boolean.valueOf(wanted).equals(plan.getPubliclyAvailable())) {
            return PlanResponse.fromPlan(plan, (wanted
                    ? "It was already on the public list. "
                    : "It was already off the public list. ") + utils.sellabilityNote(plan));
        }

        //! step 4 - flip it and save
        plan.setPubliclyAvailable(wanted);

        // TODO: update plan
        PlanDefinition savedPlan = plans.save(plan);

        // "still offered privately" is true of a live plan and false of a retired one, so it is
        // only said where it holds.
        String off = savedPlan.getStatus() == PlanStatus.RETIRED
                ? "Taken off the public list. "
                : "Taken off the public list. It can still be offered privately in a quote. ";

        return PlanResponse.fromPlan(savedPlan,
                (wanted ? "Now on the public list. " : off) + utils.sellabilityNote(savedPlan));
    }
    //! Endpoint 8 — every plan there is -----------------------------------------------

        /**
         ** 8 — lists plans with optional filters, sorting, and pagination.
        */
        public PageResponse<PlanSummaryResponse> listPlans(PlanSearchRequest request) {

        // The paging, the size cap and the sort allow-list are all one shared piece now, on
        // PageResponse — the type this method already returns. These lines lived here first and
        // #28 needed the identical ones, which is when two copies of "is the page negative"
        // became a thing that could disagree. The four refusals and their wording are unchanged.
        Pageable pageable = PageResponse.pageableOf(request.page(), request.size(), request.sort(),
                SORTABLE_PLAN_FIELDS, SORTABLE_PLAN_FIELD_NAMES, PLAN_DEFINITION_ORDER);

        // TODO: search plans
        Page<PlanDefinition> plansPage = plans.search(request, pageable);

        return PageResponse.from(plansPage, PlanSummaryResponse::fromPlan);
        }
    //! Endpoint 10 — one version in full ----------------------------------------------

    /**
     * #10 — one plan, everything about it, features included.
     *
     * <p>What somebody sees after picking a row out of #8. The list endpoint reports a
     * feature <i>count</i> so a page of rows stays readable; this is where the features
     * themselves are.
     *
     * <p>Each feature comes back with the label and description from {@code FeatureCode}, so a
     * screen showing "what this plan includes" does not have to keep its own copy of the wording
     * for twenty-four features.
     *
     * <p>Also carries {@code schoolsOnThisPlan}, which is not in the endpoint's field list.
     * It is the question somebody looking at one plan has — can this be retired, or is
     * somebody still on it — and answering it costs one indexed count. It counts every
     * subscription that ever pointed at the plan, cancelled and expired ones included:
     * "nobody is on it now" and "nobody ever was" are different answers.
     */
    public PlanDetailResponse getPlan(String code) {
        //! step 1 - find the plan, or 404
        PlanDefinition plan = utils.loadPlan(code);

        //! step 2 - who is on it
        // TODO: count subscriptions
        long schoolsOnThisPlan = subscriptions.countByPlanDefinitionDocsId(plan.getId());

        //! step 3 - say what the number means, so a zero is not read as a guess
        String note = schoolsOnThisPlan == 0
                ? "No school has ever been on this plan."
                : schoolsOnThisPlan + " subscription(s) point at this plan, counting closed ones.";

        return PlanDetailResponse.fromPlan(plan, schoolsOnThisPlan, note);
    }
}
