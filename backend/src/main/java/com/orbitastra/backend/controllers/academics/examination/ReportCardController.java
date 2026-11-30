package com.orbitastra.backend.controllers.academics.examination;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.orbitastra.backend.common.access.ActionGate;
import com.orbitastra.backend.common.current.CurrentSchoolResolver;
import com.orbitastra.backend.dto.academics.reportcard.request.ReportCardPublishRequest;
import com.orbitastra.backend.dto.academics.reportcard.request.ReportCardReviewRequest;
import com.orbitastra.backend.dto.academics.reportcard.request.ReportCardSaveRequest;
import com.orbitastra.backend.dto.academics.reportcard.request.ReportCardSearchRequest;
import com.orbitastra.backend.dto.academics.reportcard.response.ReportCardDraftResponse;
import com.orbitastra.backend.dto.academics.reportcard.response.ReportCardListResponse;
import com.orbitastra.backend.dto.academics.reportcard.response.ReportCardResponse;
import com.orbitastra.backend.dto.academics.reportcard.response.ReportCardsPublishedResponse;
import com.orbitastra.backend.models.core.School;
import com.orbitastra.backend.services.academics.examination.ReportCardService;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;

/**
 * Report cards — a child's results for a term, made one student record at a time and snapshotted.
 * Endpoints #29–#35 of {@code controllers/academics/examination/README.md}; #29, #29b, #30, #31, #33 and #34 are built.
 *
 * <p>Working out and saving a card are addressed by the <b>student record</b> — the child's placement
 * this year — because that is what a card snapshots: its class, section and roll number. A card
 * that is already saved is addressed by its own id.
 */
@RestController
@RequestMapping("/schools/current/academic-years/{year}")
@RequiredArgsConstructor
public class ReportCardController {

    private final ReportCardService reportCardService;
    private final CurrentSchoolResolver currentSchool;
    private final ActionGate gate;

    /**
     * Endpoint #29b — <b>one student's report card, worked out but not saved</b>: subjects with every
     * paper as a component, totals, grades, result and attendance, from the term's exams and the
     * register, for the record's section. Not-final marks and weights that do not add up come back
     * as {@code warnings}, never a refusal, so the form can always be filled. Its fields are the
     * body #29 takes.
     *
     * <pre>
     * 404 ACADEMIC_YEAR_NOT_FOUND     no year of that name in this school
     * 404 STUDENT_RECORD_NOT_FOUND    no student record of that id in this year
     * 409 STUDENT_RECORD_CANCELLED    the record was cancelled
     * 404 TERM_NOT_FOUND              no term of that id in this year
     * 400 VALIDATION_FAILED           termDocsId missing
     * 400 TENANT_NOT_RESOLVED         no idtoken cookie
     * </pre>
     *
     * <p><b>No gates.</b> A read.
     */
    @GetMapping("/student-records/{studentAcademicRecordDocsId}/report-cards/draft")
    public ResponseEntity<ReportCardDraftResponse> draft(@PathVariable String year,
            @PathVariable String studentAcademicRecordDocsId, @RequestParam String termDocsId) {

        return ResponseEntity.ok(reportCardService.draftCard(year, studentAcademicRecordDocsId, termDocsId));
    }

    /**
     * Endpoint #29 — <b>save one student's report card</b> for a term, as DRAFT — what is sent is
     * what is stored, usually #29b's draft after editing. The record's class, section and roll and
     * the term's name are the server's. A DRAFT or REVIEWED card is replaced; after a REVOKED one,
     * the next version. Always 200 with the saved card — {@code reportVersion} and {@code nextStep}
     * say whether it was new or replaced.
     *
     * <pre>
     * 404 ACADEMIC_YEAR_NOT_FOUND     no year of that name in this school
     * 404 STUDENT_RECORD_NOT_FOUND    no student record of that id in this year
     * 409 STUDENT_RECORD_CANCELLED    the record was cancelled
     * 404 TERM_NOT_FOUND              no term of that id in this year
     * 409 RESULTS_LOCKED              the year's or the term's results are locked — says which
     * 400 CARD_NUMBERS_DO_NOT_ADD_UP  marks above their maximum, a subject twice, attendance above the days
     * 409 CARD_ALREADY_PUBLISHED      the student's card for the term is published — revoke it first
     * 400 VALIDATION_FAILED           a required field missing, a negative number, a percentage above 100
     * 400 INVALID_VALUE               a resultStatus, subjectType or attendanceStatus that does not exist
     * 409 SCHOOL_NOT_EDITABLE         the school is suspended or closed
     * 409 ACADEMIC_YEAR_NOT_RUNNING   the year is not the one the school is running
     * 400 TENANT_NOT_RESOLVED         no idtoken cookie
     * </pre>
     */
    @PostMapping("/student-records/{studentAcademicRecordDocsId}/report-cards")
    public ResponseEntity<ReportCardResponse> save(@PathVariable String year,
            @PathVariable String studentAcademicRecordDocsId, @Valid @RequestBody ReportCardSaveRequest request) {

        //! Gate 1 — is the school itself live ---------------------------------------------
        //! Gate 2 — is the school paying --------------------------------------------------
        //! Gate 4 — is this the year the school is running --------------------------------
        School school = currentSchool.require();
        gate.requireActiveSchool(school);
        gate.requireUsableSubscription(school);
        gate.requireYearMarkedAsRunning(school, year);

        return ResponseEntity.ok(reportCardService.saveCard(year, studentAcademicRecordDocsId, request));
    }

    /**
     * Endpoint #31 — <b>one saved card in full</b>, exactly as stored: subjects with every paper,
     * totals, grade, result, attendance, remarks, rank once published, and its status and version.
     * What gets printed.
     *
     * <pre>
     * 404 ACADEMIC_YEAR_NOT_FOUND     no year of that name in this school
     * 404 REPORT_CARD_NOT_FOUND       no card of that id in this year
     * 400 TENANT_NOT_RESOLVED         no idtoken cookie
     * </pre>
     *
     * <p><b>No gates.</b> A read.
     */
    @GetMapping("/report-cards/{reportCardDocsId}")
    public ResponseEntity<ReportCardResponse> card(@PathVariable String year, @PathVariable String reportCardDocsId) {

        return ResponseEntity.ok(reportCardService.getCard(year, reportCardDocsId));
    }

    /**
     * Endpoint #33 — <b>mark a card as reviewed</b>: {@code DRAFT} → {@code REVIEWED}, with who did it
     * and when. Checked and ready — #34 publishes a section's reviewed cards together. The card's
     * {@code version} is required.
     *
     * <pre>
     * 404 ACADEMIC_YEAR_NOT_FOUND     no year of that name in this school
     * 404 REPORT_CARD_NOT_FOUND       no card of that id in this year
     * 409 CONCURRENT_MODIFICATION     the card changed since this version was read
     * 409 CARD_ALREADY_REVIEWED       the card is already REVIEWED
     * 409 CARD_NOT_DRAFT              the card is PUBLISHED or REVOKED
     * 409 RESULTS_LOCKED              the year's or the term's results are locked — says which
     * 400 VALIDATION_FAILED           no version
     * 409 SCHOOL_NOT_EDITABLE         the school is suspended or closed
     * 409 ACADEMIC_YEAR_NOT_RUNNING   the year is not the one the school is running
     * 400 TENANT_NOT_RESOLVED         no idtoken cookie
     * </pre>
     */
    @PostMapping("/report-cards/{reportCardDocsId}/review")
    public ResponseEntity<ReportCardResponse> review(@PathVariable String year, @PathVariable String reportCardDocsId,
            @Valid @RequestBody ReportCardReviewRequest request) {

        //! Gate 1 — is the school itself live ---------------------------------------------
        //! Gate 2 — is the school paying --------------------------------------------------
        //! Gate 4 — is this the year the school is running --------------------------------
        School school = currentSchool.require();
        gate.requireActiveSchool(school);
        gate.requireUsableSubscription(school);
        gate.requireYearMarkedAsRunning(school, year);

        return ResponseEntity.ok(reportCardService.reviewCard(year, reportCardDocsId, request));
    }

    /**
     * Endpoint #30 — <b>a section's report cards for a term</b>: the latest version of each child's
     * card, in roll order, with total, percentage, grade, result, status and version, and how many
     * cards are in each status. {@code ?status=DRAFT} is who still needs reviewing. Not paged — a
     * section is read whole.
     *
     * <pre>
     * 404 ACADEMIC_YEAR_NOT_FOUND     no year of that name in this school
     * 404 TERM_NOT_FOUND              no term of that id in this year
     * 404 CLASS_NOT_FOUND             no class of that id in this year
     * 400 SECTION_NOT_IN_CLASS        the class has no such section
     * 400 VALIDATION_FAILED           termDocsId, classDocsId or sectionNo missing, or a status that does not exist
     * 400 TENANT_NOT_RESOLVED         no idtoken cookie
     * </pre>
     *
     * <p><b>No gates.</b> A read.
     */
    @GetMapping("/report-cards")
    public ResponseEntity<ReportCardListResponse> list(@PathVariable String year,
            @Valid ReportCardSearchRequest request) {

        return ResponseEntity.ok(reportCardService.listCards(year, request));
    }

    /**
     * Endpoint #34 — <b>publish a section's reviewed cards for a term, all at once</b>, and set their
     * class ranks. Refused while any child's latest card is still DRAFT. Ranks are by overall
     * percentage, ties shared (1, 1, 3); a card already published keeps its rank. Allowed while
     * results are locked.
     *
     * <pre>
     * 404 ACADEMIC_YEAR_NOT_FOUND     no year of that name in this school
     * 404 TERM_NOT_FOUND              no term of that id in this year
     * 404 CLASS_NOT_FOUND             no class of that id in this year
     * 400 SECTION_NOT_IN_CLASS        the class has no such section
     * 409 CARDS_NOT_REVIEWED          a card of the section is still DRAFT — with the count
     * 409 NOTHING_TO_PUBLISH          no card of the section is REVIEWED
     * 400 VALIDATION_FAILED           termDocsId, classDocsId or sectionNo missing
     * 409 SCHOOL_NOT_EDITABLE         the school is suspended or closed
     * 409 ACADEMIC_YEAR_NOT_RUNNING   the year is not the one the school is running
     * 400 TENANT_NOT_RESOLVED         no idtoken cookie
     * </pre>
     */
    @PostMapping("/report-cards/publish")
    public ResponseEntity<ReportCardsPublishedResponse> publish(@PathVariable String year,
            @Valid @RequestBody ReportCardPublishRequest request) {

        //! Gate 1 — is the school itself live ---------------------------------------------
        //! Gate 2 — is the school paying --------------------------------------------------
        //! Gate 4 — is this the year the school is running --------------------------------
        School school = currentSchool.require();
        gate.requireActiveSchool(school);
        gate.requireUsableSubscription(school);
        gate.requireYearMarkedAsRunning(school, year);

        return ResponseEntity.ok(reportCardService.publishCards(year, request));
    }
}
