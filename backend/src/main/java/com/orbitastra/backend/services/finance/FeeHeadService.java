package com.orbitastra.backend.services.finance;

import java.math.BigDecimal;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.stream.Collectors;

import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;

import com.orbitastra.backend.common.error.exception.ApiException;
import com.orbitastra.backend.common.text.TextHelper;
import com.orbitastra.backend.common.web.PageResponse;
import com.orbitastra.backend.dto.finance.feehead.request.FeeHeadCreateRequest;
import com.orbitastra.backend.dto.finance.feehead.request.FeeHeadSearchRequest;
import com.orbitastra.backend.dto.finance.feehead.response.FeeHeadResponse;
import com.orbitastra.backend.models.common.enums.CurrencyCode;
import com.orbitastra.backend.models.core.School;
import com.orbitastra.backend.models.finance.config.FeeHead;
import com.orbitastra.backend.repositories.finance.feehead.FeeHeadRepository;
import com.orbitastra.backend.services.finance.utils.FeeHeadServiceUtils;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

/**
 * The school's list of things it charges for. Finance endpoints #1 to #4; #1 to #3 are built.
 *
 * <p>A fee head is only a setting. What a class really pays is decided in a fee structure, and a
 * bill keeps its own copy of the head's name and code, so changing a head later never changes an
 * old bill.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class FeeHeadService {

    private final FeeHeadRepository feeHeads;
    private final FeeHeadServiceUtils utils;

    /** What #2 can sort by, as typed (any case) -> the field in the database. */
    private static final Map<String, String> SORTABLE_FEE_HEAD_FIELDS = new LinkedHashMap<>();

    static {
        SORTABLE_FEE_HEAD_FIELDS.put("sortorder", "sortOrder");
        SORTABLE_FEE_HEAD_FIELDS.put("name", "name");
        SORTABLE_FEE_HEAD_FIELDS.put("headcode", "headCode");
        SORTABLE_FEE_HEAD_FIELDS.put("category", "category");
        SORTABLE_FEE_HEAD_FIELDS.put("createdat", "createdAt");
        SORTABLE_FEE_HEAD_FIELDS.put("updatedat", "updatedAt");
    }

    /** The same set as a sentence, for the refusal to list. */
    private static final String SORTABLE_FEE_HEAD_FIELD_NAMES =
            SORTABLE_FEE_HEAD_FIELDS.values().stream().collect(Collectors.joining(", "));

    /** The order a list and a printed bill use: sortOrder first, then the name to break ties. */
    private static final Sort FEE_HEAD_ORDER = Sort.by(Sort.Order.asc("sortOrder"), Sort.Order.asc("name"));

    /**
     * Endpoint #1 — add a fee head.
     *
     * <p>The code is tidied (trimmed, capitals) and must be free in this school. Amounts are kept
     * to two decimal places. A head that is not taxable drops any tax rate sent, and one that allows
     * no concession drops any yearly limit sent, so the two never disagree. The currency is INR
     * unless one is given.
     *
     * @param school the school open in the sign-in; the controller's gates have already checked it
     *               is live and paying
     */
    public FeeHeadResponse createFeeHead(School school, FeeHeadCreateRequest request) {

        //! Step 1 - the code, tidied, and free in this school. This check is what refuses a
        //! repeat: the unique index is built on demand, so a database that has never synced has
        //! no such rule of its own.
        log.info("[createFeeHead] Step 1: Checking the head code for school {}", school.getId());
        String headCode = utils.tidyHeadCode(request.headCode());
        // TODO: check fee head exists
        if (feeHeads.existsBySchoolIdAndHeadCode(school.getId(), headCode)) {
            throw ApiException.conflict("FEE_HEAD_CODE_TAKEN",
                    "This school already has a fee head coded " + headCode + ". Pick another code, or "
                            + "edit the one that exists.");
        }

        //! Step 2 - tax. A taxable head needs its rate; a head with no tax keeps no rate.
        boolean taxable = Boolean.TRUE.equals(request.taxable());
        BigDecimal taxRate = taxable ? utils.twoPlaces(request.taxRatePercent()) : null;
        if (taxable && taxRate == null) {
            throw ApiException.badRequest("TAX_RATE_REQUIRED",
                    "This fee head is taxable, so say the tax rate as a share, such as 18 for 18%. Or send "
                            + "taxable as false.");
        }

        //! Step 3 - discounts. A head that allows no concession keeps no yearly limit.
        boolean concessionAllowed = request.concessionAllowed() == null || request.concessionAllowed();
        BigDecimal concessionLimit = concessionAllowed ? utils.twoPlaces(request.maximumConcessionPerYear()) : null;

        //! Step 4 - build it. schoolId is set here on purpose: nothing checks a document on save,
        //! and a head saved without it would be invisible to every query of this school.
        log.info("[createFeeHead] Step 2: Saving fee head {} for school {}", headCode, school.getId());
        FeeHead head = FeeHead.builder()
                .schoolId(school.getId())
                .headCode(headCode)
                .name(request.name().trim())
                .description(TextHelper.blankToNull(request.description()))
                .category(request.category())
                .frequency(request.frequency())
                .defaultAmount(utils.twoPlaces(request.defaultAmount()))
                .currencyCode(request.currencyCode() == null ? CurrencyCode.INR : request.currencyCode())
                .taxable(taxable)
                .taxRatePercent(taxRate)
                .refundable(Boolean.TRUE.equals(request.refundable()))
                .concessionAllowed(concessionAllowed)
                .maximumConcessionPerYear(concessionLimit)
                .lateFeeApplicable(request.lateFeeApplicable() == null || request.lateFeeApplicable())
                .sortOrder(request.sortOrder() == null ? 0 : request.sortOrder())
                .build();

        //! Step 5 - save it
        // TODO: insert fee head
        FeeHead saved = feeHeads.save(head);
        log.info("[createFeeHead] Done: fee head {} saved with id {}", headCode, saved.getId());

        return FeeHeadResponse.fromFeeHead(saved,
                "Fee head " + headCode + " is ready to use. Next, put it on a class's fee structure for the "
                        + "year (#5) with the amount that class pays.");
    }

    /**
     * Endpoint #2 — the school's fee heads, one page at a time, in sortOrder then name unless
     * another order is asked for. Filtered by category, by switched on or off, and by a word in
     * the name or code.
     *
     * @param school the school open in the sign-in; no gate runs on a read
     */
    public PageResponse<FeeHeadResponse> listFeeHeads(School school, FeeHeadSearchRequest request) {

        //! Step 1 - the paging and the order, checked before anything is read
        Pageable pageable = PageResponse.pageableOf(request.page(), request.size(), request.sort(),
                SORTABLE_FEE_HEAD_FIELDS, SORTABLE_FEE_HEAD_FIELD_NAMES, FEE_HEAD_ORDER);

        //! Step 2 - one page, filtered and ordered in the database. No nextStep on a row: a read
        //! changed nothing.
        log.info("[listFeeHeads] Step 1: Reading fee heads of school {}", school.getId());
        // TODO: search fee heads
        return PageResponse.from(feeHeads.search(school.getId(), request, pageable), FeeHeadResponse::fromFeeHead);
    }

    /**
     * Endpoint #3 — one fee head, by its document id.
     *
     * <p>Looked up with the school, never by id alone: another school's id is a real id, and it
     * answers 404 here rather than that school's head.
     *
     * @param school the school open in the sign-in; no gate runs on a read
     */
    public FeeHeadResponse getFeeHead(School school, String feeHeadDocsId) {

        //! Step 1 - the head, in this school only
        log.info("[getFeeHead] Step 1: Reading fee head {} of school {}", feeHeadDocsId, school.getId());
        // TODO: read fee head
        FeeHead head = feeHeads.findByIdAndSchoolId(feeHeadDocsId, school.getId())
                .orElseThrow(() -> ApiException.notFound("FEE_HEAD_NOT_FOUND",
                        "No fee head with this id in your school. The list (#2) has every id."));

        return FeeHeadResponse.fromFeeHead(head);
    }
}
