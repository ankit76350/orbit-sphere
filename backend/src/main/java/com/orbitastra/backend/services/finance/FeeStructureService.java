package com.orbitastra.backend.services.finance;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;

import com.orbitastra.backend.common.error.exception.ApiException;
import com.orbitastra.backend.common.text.TextHelper;
import com.orbitastra.backend.common.time.Dates;
import com.orbitastra.backend.common.web.PageResponse;
import com.orbitastra.backend.dto.finance.feestructure.request.FeeStructureCreateRequest;
import com.orbitastra.backend.dto.finance.feestructure.request.FeeStructureSearchRequest;
import com.orbitastra.backend.dto.finance.feestructure.response.FeeStructureResponse;
import com.orbitastra.backend.dto.finance.feestructure.response.FeeStructureRowResponse;
import com.orbitastra.backend.models.academics.structure.AcademicTerm;
import com.orbitastra.backend.models.academics.structure.SchoolClass;
import com.orbitastra.backend.models.common.enums.CurrencyCode;
import com.orbitastra.backend.models.core.AcademicYear;
import com.orbitastra.backend.models.core.School;
import com.orbitastra.backend.models.finance.config.FeeHead;
import com.orbitastra.backend.models.finance.config.FeeStructure;
import com.orbitastra.backend.models.finance.config.embedded.FeeInstallment;
import com.orbitastra.backend.models.finance.config.embedded.FeeStructureLine;
import com.orbitastra.backend.models.finance.enums.FeeFrequency;
import com.orbitastra.backend.repositories.academics.academicterm.AcademicTermRepository;
import com.orbitastra.backend.repositories.academics.schoolclass.SchoolClassRepository;
import com.orbitastra.backend.repositories.core.academicyear.AcademicYearRepository;
import com.orbitastra.backend.repositories.finance.feehead.FeeHeadRepository;
import com.orbitastra.backend.repositories.finance.feeinvoice.FeeInvoiceRepository;
import com.orbitastra.backend.repositories.finance.feestructure.FeeStructureRepository;
import com.orbitastra.backend.services.finance.utils.FeeStructureServiceUtils;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

/**
 * What one class pays in one year, and when. Finance endpoints #5 to #11 of the plan in
 * {@code controllers/finance/README.md}; #5 to #7 are built.
 *
 * <p>Only the endpoint methods live here. The small jobs around the database calls are in
 * {@link FeeStructureServiceUtils}.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class FeeStructureService {

    private final FeeStructureRepository feeStructures;
    private final FeeHeadRepository feeHeads;
    private final FeeInvoiceRepository feeInvoices;
    private final AcademicYearRepository academicYears;
    private final SchoolClassRepository schoolClasses;
    private final AcademicTermRepository academicTerms;
    private final FeeStructureServiceUtils utils;

    /** What the list (#6) may be sorted by: what is typed, in small letters, to the field's name. */
    private static final Map<String, String> SORTABLE_FEE_STRUCTURE_FIELDS = new LinkedHashMap<>();

    static {
        SORTABLE_FEE_STRUCTURE_FIELDS.put("structurecode", "structureCode");
        SORTABLE_FEE_STRUCTURE_FIELDS.put("name", "name");
        SORTABLE_FEE_STRUCTURE_FIELDS.put("status", "status");
        SORTABLE_FEE_STRUCTURE_FIELDS.put("annualtotal", "annualTotal");
        SORTABLE_FEE_STRUCTURE_FIELDS.put("effectivefrom", "effectiveFrom");
        SORTABLE_FEE_STRUCTURE_FIELDS.put("createdat", "createdAt");
        SORTABLE_FEE_STRUCTURE_FIELDS.put("updatedat", "updatedAt");
    }

    /** The same set as a sentence, for the refusal to list. */
    private static final String SORTABLE_FEE_STRUCTURE_FIELD_NAMES =
            SORTABLE_FEE_STRUCTURE_FIELDS.values().stream().collect(Collectors.joining(", "));

    /** The order unless one is asked for: by code, and the newest of a code first. */
    private static final Sort FEE_STRUCTURE_ORDER = Sort.by(Sort.Order.asc("structureCode"), Sort.Order.desc("createdAt"));

    /**
     * Endpoint #5 — make a draft fee structure: code, name, class (or every class), the lines and
     * the parts.
     *
     * <p>Checks the year exists, the code is free in the year, the class (if any) is this year's
     * and switched on, every fee head is this school's and switched on, no head is used twice, and
     * every part's due date is inside the year and in order. Every part uses a share or every part
     * uses a fixed amount, never a mix. Whether the parts add up is left to #9, so a half-done
     * draft can be saved.
     *
     * @param school the school open in the sign-in; the controller's gates have already checked it
     *               is live and paying
     * @param yearName the academic year in the path, such as "2026-2027"
     */
    public FeeStructureResponse createFeeStructure(School school, String yearName, FeeStructureCreateRequest request) {

        //! Step 1 - the year, in this school only. A structure belongs to a year, so an unknown
        //! year is a 404 before anything else is looked at.
        String year = yearName == null ? "" : yearName.trim();
        log.info("[createFeeStructure] Step 1: Reading academic year '{}' of school {}", year, school.getId());
        // TODO: read academic year
        AcademicYear academicYear = academicYears.findBySchoolIdAndName(school.getId(), year)
                .orElseThrow(() -> ApiException.notFound("ACADEMIC_YEAR_NOT_FOUND",
                        "No academic year called '" + year + "' in this school."));

        //! Step 2 - the code, tidied, and free in this school's year. This check is what refuses a
        //! repeat: the unique index is built on demand, so a database that has never synced has
        //! no such rule of its own.
        String structureCode = utils.tidyStructureCode(request.structureCode());
        // TODO: check fee structure exists
        if (feeStructures.existsBySchoolIdAndAcademicYearAndStructureCode(school.getId(), year, structureCode)) {
            throw ApiException.conflict("FEE_STRUCTURE_CODE_TAKEN",
                    "This school already has a fee structure coded " + structureCode + " in " + year
                            + ". Pick another code.");
        }

        //! Step 3 - the class, when the plan is for one class: this year's, and switched on
        String classDocsId = TextHelper.blankToNull(request.classDocsId());
        String className = null;
        if (classDocsId != null) {
            log.info("[createFeeStructure] Step 2: Reading class {} of year '{}'", classDocsId, year);
            // TODO: read school class
            SchoolClass schoolClass = schoolClasses.findByIdAndSchoolIdAndAcademicYear(classDocsId, school.getId(), year)
                    .orElseThrow(() -> ApiException.notFound("CLASS_NOT_FOUND",
                            "No class with id '" + classDocsId + "' in '" + year + "'. Leave classDocsId out for "
                                    + "a plan that covers every class."));
            if (!Boolean.TRUE.equals(schoolClass.getActive())) {
                throw ApiException.conflict("CLASS_SWITCHED_OFF",
                        "Class " + schoolClass.getName() + " is switched off, so no fee structure can be made for it.");
            }
            className = schoolClass.getName();
        }

        //! Step 4 - the dates bills may be made between: the year's own unless given, and never
        //! outside the year
        LocalDate from = request.effectiveFrom() == null ? academicYear.getStartDate() : request.effectiveFrom();
        LocalDate until = request.effectiveUntil() == null ? academicYear.getEndDate() : request.effectiveUntil();
        if (from.isBefore(academicYear.getStartDate()) || until.isAfter(academicYear.getEndDate()) || from.isAfter(until)) {
            throw ApiException.badRequest("EFFECTIVE_DATES_INVALID",
                    "The dates bills may be made between must lie inside " + year + " ("
                            + Dates.readable(academicYear.getStartDate()) + " to " + Dates.readable(academicYear.getEndDate())
                            + "), with the first not after the last. You sent " + Dates.readable(from) + " to "
                            + Dates.readable(until) + ".");
        }

        //! Step 5 - the lines: every head this school's and switched on, none used twice, and a
        //! real frequency for each so the year's total can be added up
        Set<String> headIds = new LinkedHashSet<>();
        for (FeeStructureCreateRequest.LineRequest line : request.lines()) {
            if (!headIds.add(line.feeHeadDocsId().trim())) {
                throw ApiException.badRequest("FEE_HEAD_REPEATED",
                        "Fee head " + line.feeHeadDocsId().trim() + " is on two lines. Put each head on one line "
                                + "with the full amount.");
            }
        }
        log.info("[createFeeStructure] Step 3: Reading the {} fee heads the lines point at", headIds.size());
        // TODO: read fee heads
        Map<String, FeeHead> headsById = feeHeads.findBySchoolIdAndIdIn(school.getId(), headIds).stream()
                .collect(Collectors.toMap(FeeHead::getId, Function.identity()));

        List<FeeStructureLine> lines = new ArrayList<>();
        Map<Integer, Integer> timesAYear = new HashMap<>();
        BigDecimal annualTotal = BigDecimal.ZERO.setScale(2);
        int lineNo = 0;
        for (FeeStructureCreateRequest.LineRequest line : request.lines()) {
            lineNo++;
            FeeHead head = headsById.get(line.feeHeadDocsId().trim());
            if (head == null) {
                throw ApiException.notFound("FEE_HEAD_NOT_FOUND",
                        "Line " + lineNo + ": no fee head with id '" + line.feeHeadDocsId().trim()
                                + "' in your school. The fee head list (#2) has every id.");
            }
            if (!Boolean.TRUE.equals(head.getActive())) {
                throw ApiException.conflict("FEE_HEAD_SWITCHED_OFF",
                        "Line " + lineNo + ": fee head " + head.getHeadCode() + " is switched off. Switch it on (#4) "
                                + "or leave it off the plan.");
            }
            FeeFrequency frequency = line.frequency() == null ? head.getFrequency() : line.frequency();
            int times = utils.timesAYear(frequency, lineNo);
            BigDecimal amount = utils.twoPlaces(line.amount());
            annualTotal = annualTotal.add(amount.multiply(BigDecimal.valueOf(times)));
            timesAYear.put(lineNo, times);
            lines.add(FeeStructureLine.builder()
                    .lineNo(lineNo)
                    .feeHeadDocsId(head.getId())
                    .amount(amount)
                    .frequency(frequency)
                    .mandatory(line.mandatory() == null || line.mandatory())
                    .concessionAllowed(line.concessionAllowed() == null || line.concessionAllowed())
                    .remarks(TextHelper.blankToNull(line.remarks()))
                    .build());
        }

        //! Step 6 - the parts: all by share or all by fixed amount, due dates inside the year and
        //! in order, bills not sent after they are due, and any term named this year's
        boolean byShare = request.installments().get(0).sharePercent() != null;
        Set<String> termIds = new HashSet<>();
        LocalDate lastDue = null;
        int partNo = 0;
        for (FeeStructureCreateRequest.InstallmentRequest part : request.installments()) {
            partNo++;
            boolean hasShare = part.sharePercent() != null;
            boolean hasFixed = part.fixedAmount() != null;
            if (hasShare == hasFixed || hasShare != byShare) {
                throw ApiException.badRequest("INSTALLMENT_SPLIT_INVALID",
                        "Part " + partNo + " must have exactly one of sharePercent and fixedAmount, and every part "
                                + "must split the same way: all by share, or all by fixed amount.");
            }
            if (part.dueDate().isBefore(academicYear.getStartDate()) || part.dueDate().isAfter(academicYear.getEndDate())) {
                throw ApiException.badRequest("DUE_DATE_OUTSIDE_ACADEMIC_YEAR",
                        "Part " + partNo + " is due " + Dates.readable(part.dueDate()) + ", outside " + year + " ("
                                + Dates.readable(academicYear.getStartDate()) + " to "
                                + Dates.readable(academicYear.getEndDate()) + ").");
            }
            if (lastDue != null && !part.dueDate().isAfter(lastDue)) {
                throw ApiException.badRequest("DUE_DATES_OUT_OF_ORDER",
                        "Part " + partNo + " is due " + Dates.readable(part.dueDate()) + ", not after part " + (partNo - 1)
                                + " due " + Dates.readable(lastDue) + ". List the parts in date order, each later "
                                + "than the one before.");
            }
            if (part.invoiceDate() != null && part.invoiceDate().isAfter(part.dueDate())) {
                throw ApiException.badRequest("INVOICE_DATE_AFTER_DUE_DATE",
                        "Part " + partNo + " would send its bills on " + Dates.readable(part.invoiceDate())
                                + ", after they are due on " + Dates.readable(part.dueDate()) + ".");
            }
            lastDue = part.dueDate();
            if (TextHelper.blankToNull(part.termDocsId()) != null) {
                termIds.add(part.termDocsId().trim());
            }
        }
        Map<String, AcademicTerm> termsById = new HashMap<>();
        if (!termIds.isEmpty()) {
            log.info("[createFeeStructure] Step 4: Reading the {} terms the parts name", termIds.size());
            // TODO: read academic terms
            termsById = academicTerms.findBySchoolIdAndAcademicYearAndIdIn(school.getId(), year, termIds).stream()
                    .collect(Collectors.toMap(AcademicTerm::getId, Function.identity()));
        }
        List<FeeInstallment> parts = new ArrayList<>();
        partNo = 0;
        for (FeeStructureCreateRequest.InstallmentRequest part : request.installments()) {
            partNo++;
            String termDocsId = TextHelper.blankToNull(part.termDocsId());
            if (termDocsId != null && !termsById.containsKey(termDocsId.trim())) {
                throw ApiException.notFound("TERM_NOT_FOUND",
                        "Part " + partNo + ": no term with id '" + termDocsId.trim() + "' in '" + year + "'.");
            }
            parts.add(FeeInstallment.builder()
                    .installmentNo(partNo)
                    .label(part.label().trim())
                    .termDocsId(termDocsId == null ? null : termDocsId.trim())
                    .dueDate(part.dueDate())
                    .invoiceDate(part.invoiceDate())
                    .sharePercent(utils.twoPlaces(part.sharePercent()))
                    .fixedAmount(utils.twoPlaces(part.fixedAmount()))
                    .graceDays(part.graceDays())
                    .lateFeeAmount(utils.twoPlaces(part.lateFeeAmount()))
                    .build());
        }

        //! Step 7 - build it. schoolId is set here on purpose: nothing checks a document on save,
        //! and a plan saved without it would be invisible to every query of this school.
        log.info("[createFeeStructure] Step 5: Saving fee structure {} for year '{}' of school {}", structureCode, year, school.getId());
        FeeStructure structure = FeeStructure.builder()
                .schoolId(school.getId())
                .academicYear(year)
                .structureCode(structureCode)
                .name(request.name().trim())
                .classDocsId(classDocsId)
                .currencyCode(request.currencyCode() == null ? CurrencyCode.INR : request.currencyCode())
                .effectiveFrom(from)
                .effectiveUntil(until)
                .annualTotal(annualTotal)
                .lines(lines)
                .installments(parts)
                .build();

        //! Step 8 - save it
        // TODO: insert fee structure
        FeeStructure saved = feeStructures.save(structure);
        log.info("[createFeeStructure] Done: fee structure {} saved with id {}", structureCode, saved.getId());

        //! The next step says now whether the parts add up, so the draft can be fixed before #9
        //! refuses it.
        BigDecimal sum = BigDecimal.ZERO;
        for (FeeInstallment part : parts) {
            sum = sum.add(byShare ? part.getSharePercent() : part.getFixedAmount());
        }
        String addUp = byShare
                ? (sum.compareTo(new BigDecimal("100")) == 0
                        ? "The shares add up to 100%."
                        : "The shares add up to " + sum.stripTrailingZeros().toPlainString() + "%, and must reach 100% before it can be switched on.")
                : (sum.compareTo(annualTotal) == 0
                        ? "The fixed amounts add up to the year's total of " + annualTotal.toPlainString() + "."
                        : "The fixed amounts add up to " + sum.toPlainString() + ", not the year's total of "
                                + annualTotal.toPlainString() + ", and must match before it can be switched on.");
        return FeeStructureResponse.fromFeeStructure(saved, headsById, timesAYear, className,
                "Draft " + structureCode + " saved for " + year + " with " + lines.size() + " line" + (lines.size() == 1 ? "" : "s")
                        + " and " + parts.size() + " part" + (parts.size() == 1 ? "" : "s") + ". " + addUp
                        + " Check it, then switch it on (#9) so it can make bills.");
    }

    /**
     * Endpoint #6 — the year's fee structures, one page at a time, by code then newest first
     * unless another order is asked for. Filtered by class, by status, and by a word in the name or
     * code.
     *
     * <p>Rows only: the lines and parts are left to #7, and a count of each stands in for them.
     *
     * @param school the school open in the sign-in; no gate runs on a read
     * @param yearName the academic year in the path
     */
    public PageResponse<FeeStructureRowResponse> listFeeStructures(School school, String yearName,
            FeeStructureSearchRequest request) {

        //! Step 1 - the paging and the order, checked before anything is read
        Pageable pageable = PageResponse.pageableOf(request.page(), request.size(), request.sort(),
                SORTABLE_FEE_STRUCTURE_FIELDS, SORTABLE_FEE_STRUCTURE_FIELD_NAMES, FEE_STRUCTURE_ORDER);

        //! Step 2 - the year must exist: "that year does not exist" and "that year has no plans"
        //! are different answers, and a school acting on the second would wait for plans that
        //! can never appear.
        String year = yearName == null ? "" : yearName.trim();
        log.info("[listFeeStructures] Step 1: Reading academic year '{}' of school {}", year, school.getId());
        // TODO: read academic year
        if (!academicYears.existsBySchoolIdAndName(school.getId(), year)) {
            throw ApiException.notFound("ACADEMIC_YEAR_NOT_FOUND",
                    "No academic year called '" + year + "' in this school.");
        }

        //! Step 3 - one page, filtered and ordered in the database. No nextStep on a row: a read
        //! changed nothing.
        log.info("[listFeeStructures] Step 2: Reading fee structures of year '{}'", year);
        // TODO: search fee structures
        return PageResponse.from(feeStructures.search(school.getId(), year, request, pageable),
                FeeStructureRowResponse::fromFeeStructure);
    }

    /**
     * Endpoint #7 — one fee structure in full: the plan, each line with the fee head it charges,
     * and each part with how many bills it has made.
     *
     * <p>Looked up with the school and the year, never by id alone: another school's id, or
     * another year's, answers 404 here rather than that plan.
     *
     * @param school the school open in the sign-in; no gate runs on a read
     * @param yearName the academic year in the path
     */
    public FeeStructureResponse getFeeStructure(School school, String yearName, String feeStructureDocsId) {

        //! Step 1 - the year must exist, so an unknown year says so rather than "no such plan"
        String year = yearName == null ? "" : yearName.trim();
        log.info("[getFeeStructure] Step 1: Reading academic year '{}' of school {}", year, school.getId());
        // TODO: read academic year
        if (!academicYears.existsBySchoolIdAndName(school.getId(), year)) {
            throw ApiException.notFound("ACADEMIC_YEAR_NOT_FOUND",
                    "No academic year called '" + year + "' in this school.");
        }

        //! Step 2 - the plan, in this school's year only
        log.info("[getFeeStructure] Step 2: Reading fee structure {} of year '{}'", feeStructureDocsId, year);
        // TODO: read fee structure
        FeeStructure structure = feeStructures.findByIdAndSchoolIdAndAcademicYear(feeStructureDocsId, school.getId(), year)
                .orElseThrow(() -> ApiException.notFound("FEE_STRUCTURE_NOT_FOUND",
                        "No fee structure with this id in '" + year + "' of your school. The list (#6) has every id."));

        //! Step 3 - the fee heads the lines point at, in one read, for their code and name. A
        //! head that has since been deleted leaves its line with the id alone.
        Set<String> headIds = new LinkedHashSet<>();
        for (FeeStructureLine line : structure.getLines()) {
            headIds.add(line.getFeeHeadDocsId());
        }
        log.info("[getFeeStructure] Step 3: Reading the {} fee heads the lines point at", headIds.size());
        // TODO: read fee heads
        Map<String, FeeHead> headsById = headIds.isEmpty() ? Map.of()
                : feeHeads.findBySchoolIdAndIdIn(school.getId(), headIds).stream()
                        .collect(Collectors.toMap(FeeHead::getId, Function.identity()));
        Map<Integer, Integer> timesAYear = new HashMap<>();
        for (FeeStructureLine line : structure.getLines()) {
            timesAYear.put(line.getLineNo(), utils.timesAYear(line.getFrequency(), line.getLineNo()));
        }

        //! Step 4 - the class's name, when the plan is for one class
        String className = null;
        if (structure.getClassDocsId() != null) {
            log.info("[getFeeStructure] Step 4: Reading class {} for its name", structure.getClassDocsId());
            // TODO: read school class
            className = schoolClasses.findByIdAndSchoolIdAndAcademicYear(structure.getClassDocsId(), school.getId(), year)
                    .map(SchoolClass::getName).orElse(null);
        }

        //! Step 5 - how many bills each part has made, counted in the database
        log.info("[getFeeStructure] Step 5: Counting the bills of fee structure {} per part", structure.getId());
        // TODO: count fee invoices
        Map<Integer, Long> invoicesByPart = feeInvoices.countByInstallment(school.getId(), structure.getId());

        return FeeStructureResponse.fromFeeStructure(structure, headsById, timesAYear, className, invoicesByPart, null);
    }
}
