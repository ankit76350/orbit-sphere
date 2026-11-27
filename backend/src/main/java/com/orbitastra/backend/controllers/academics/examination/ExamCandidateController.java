package com.orbitastra.backend.controllers.academics.examination;

import java.net.URI;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.orbitastra.backend.common.access.ActionGate;
import com.orbitastra.backend.common.current.CurrentSchoolResolver;
import com.orbitastra.backend.dto.academics.examcandidate.request.ExamCandidateDebarRequest;
import com.orbitastra.backend.dto.academics.examcandidate.request.ExamCandidateReadmitRequest;
import com.orbitastra.backend.dto.academics.examcandidate.request.ExamCandidateSearchRequest;
import com.orbitastra.backend.dto.academics.examcandidate.request.ExamCandidatesAddRequest;
import com.orbitastra.backend.dto.academics.examcandidate.response.ExamCandidateListResponse;
import com.orbitastra.backend.dto.academics.examcandidate.response.ExamCandidateResponse;
import com.orbitastra.backend.dto.academics.examcandidate.response.ExamCandidatesAddedResponse;
import com.orbitastra.backend.models.core.School;
import com.orbitastra.backend.services.academics.examination.ExamCandidateService;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;

/**
 * An exam's candidates — the children allowed to sit it. Endpoints #43–#49 of
 * {@code controllers/academics/examination/README.md}; #43–#46 and #49 are built.
 */
@RestController
@RequestMapping("/schools/current/academic-years/{year}")
@RequiredArgsConstructor
public class ExamCandidateController {

    private final ExamCandidateService examCandidateService;
    private final CurrentSchoolResolver currentSchool;
    private final ActionGate gate;

    /**
     * Endpoint #43 — <b>add the children who may sit</b>: a whole section, or the children named.
     * 201 when anyone was added, 200 when everyone already was.
     *
     * <pre>
     * 404 ACADEMIC_YEAR_NOT_FOUND     no year of that name in this school
     * 404 EXAM_NOT_FOUND              no exam of that id in this year
     * 409 EXAM_NOT_EDITABLE           the exam is COMPLETED or CANCELLED
     * 404 CLASS_NOT_FOUND             no class of that id in this year
     * 400 SECTION_NOT_IN_CLASS        the class has no such section
     * 409 SECTION_NOT_ACTIVE          the section has been switched off
     * 400 STUDENT_NOT_IN_SECTION      a named child is not in the section during the exam — names them
     * 400 VALIDATION_FAILED           no classDocsId or sectionNo, or more than 200 children
     * 409 SCHOOL_NOT_EDITABLE         the school is suspended or closed
     * 409 ACADEMIC_YEAR_NOT_RUNNING   the year is not the one the school is running
     * 400 TENANT_NOT_RESOLVED         no idtoken cookie
     * </pre>
     */
    @PostMapping("/exams/{examDocsId}/candidates")
    public ResponseEntity<ExamCandidatesAddedResponse> add(@PathVariable String year,
            @PathVariable String examDocsId, @Valid @RequestBody ExamCandidatesAddRequest request) {

        //! Gate 1 — is the school itself live ---------------------------------------------
        //! Gate 2 — is the school paying --------------------------------------------------
        //! Gate 4 — is this the year the school is running --------------------------------
        School school = currentSchool.require();
        gate.requireActiveSchool(school);
        gate.requireUsableSubscription(school);
        gate.requireYearMarkedAsRunning(school, year);

        ExamCandidatesAddedResponse response = examCandidateService.addCandidates(year, examDocsId,
                request);

        if (response.addedCount() == 0) {
            return ResponseEntity.ok(response);
        }
        return ResponseEntity
                .created(URI.create("/schools/current/academic-years/" + year + "/exams/"
                        + response.examDocsId() + "/candidates"))
                .body(response);
    }

    /**
     * Endpoint #44 — <b>the candidate list</b>: who may sit, who is debarred and why, in class,
     * section and roll order, with eligible and debarred totals and debarred by reason.
     *
     * <p>Filters, all optional: {@code classDocsId}, {@code sectionNo}, {@code status},
     * {@code debarmentReason}. {@code ?status=DEBARRED&debarmentReason=FEES_DUE} is the fee
     * defaulters. Not paged.
     *
     * <pre>
     * 404 ACADEMIC_YEAR_NOT_FOUND     no year of that name in this school
     * 404 EXAM_NOT_FOUND              no exam of that id in this year
     * 404 CLASS_NOT_FOUND             classDocsId sent, and not a class of this year
     * 400 VALIDATION_FAILED           a status or debarmentReason that does not exist
     * 400 TENANT_NOT_RESOLVED         no idtoken cookie
     * </pre>
     *
     * <p><b>No gates.</b> A read.
     */
    @GetMapping("/exams/{examDocsId}/candidates")
    public ResponseEntity<ExamCandidateListResponse> list(@PathVariable String year,
            @PathVariable String examDocsId, ExamCandidateSearchRequest request) {

        return ResponseEntity.ok(examCandidateService.listCandidates(year, examDocsId, request));
    }

    /**
     * Endpoint #45 — <b>stop a child from sitting</b>, with a reason. They leave the register of
     * every paper still to come; a paper already sat keeps its entry. The candidate's
     * {@code version} is required.
     *
     * <pre>
     * 400 NOTE_REQUIRED               reason OTHER with no note
     * 404 ACADEMIC_YEAR_NOT_FOUND     no year of that name in this school
     * 404 CANDIDATE_NOT_FOUND         no candidate of that id in this year
     * 409 CONCURRENT_MODIFICATION     the candidate changed since this version was read
     * 409 CANDIDATE_ALREADY_DEBARRED  the child is already debarred
     * 409 EXAM_NOT_EDITABLE           the exam is COMPLETED or CANCELLED
     * 400 INVALID_VALUE               a reason that does not exist — the message lists the five
     * 400 VALIDATION_FAILED           no reason, no version, or a note over 500
     * 409 SCHOOL_NOT_EDITABLE         the school is suspended or closed
     * 409 ACADEMIC_YEAR_NOT_RUNNING   the year is not the one the school is running
     * 400 TENANT_NOT_RESOLVED         no idtoken cookie
     * </pre>
     */
    @PostMapping("/exam-candidates/{examCandidateDocsId}/debar")
    public ResponseEntity<ExamCandidateResponse> debar(@PathVariable String year,
            @PathVariable String examCandidateDocsId,
            @Valid @RequestBody ExamCandidateDebarRequest request) {

        //! Gate 1 — is the school itself live ---------------------------------------------
        //! Gate 2 — is the school paying --------------------------------------------------
        //! Gate 4 — is this the year the school is running --------------------------------
        School school = currentSchool.require();
        gate.requireActiveSchool(school);
        gate.requireUsableSubscription(school);
        gate.requireYearMarkedAsRunning(school, year);

        return ResponseEntity.ok(examCandidateService.debarCandidate(year, examCandidateDocsId,
                request));
    }

    /**
     * Endpoint #46 — <b>let a debarred child back in</b>. They are back on the register of every
     * paper still to come. The candidate's {@code version} is required.
     *
     * <pre>
     * 404 ACADEMIC_YEAR_NOT_FOUND     no year of that name in this school
     * 404 CANDIDATE_NOT_FOUND         no candidate of that id in this year
     * 409 CONCURRENT_MODIFICATION     the candidate changed since this version was read
     * 409 CANDIDATE_NOT_DEBARRED      the child is not debarred
     * 409 EXAM_NOT_EDITABLE           the exam is COMPLETED or CANCELLED
     * 400 VALIDATION_FAILED           no version, or a note over 500
     * 409 SCHOOL_NOT_EDITABLE         the school is suspended or closed
     * 409 ACADEMIC_YEAR_NOT_RUNNING   the year is not the one the school is running
     * 400 TENANT_NOT_RESOLVED         no idtoken cookie
     * </pre>
     */
    @PostMapping("/exam-candidates/{examCandidateDocsId}/readmit")
    public ResponseEntity<ExamCandidateResponse> readmit(@PathVariable String year,
            @PathVariable String examCandidateDocsId,
            @Valid @RequestBody ExamCandidateReadmitRequest request) {

        //! Gate 1 — is the school itself live ---------------------------------------------
        //! Gate 2 — is the school paying --------------------------------------------------
        //! Gate 4 — is this the year the school is running --------------------------------
        School school = currentSchool.require();
        gate.requireActiveSchool(school);
        gate.requireUsableSubscription(school);
        gate.requireYearMarkedAsRunning(school, year);

        return ResponseEntity.ok(examCandidateService.readmitCandidate(year, examCandidateDocsId,
                request));
    }

    /**
     * Endpoint #49 — <b>remove a child added by mistake</b>. Refused once the child has a hall
     * entry or a mark in the exam — debar them instead. The candidate's {@code ?version=} is
     * required. 204, no body.
     *
     * <pre>
     * 404 ACADEMIC_YEAR_NOT_FOUND     no year of that name in this school
     * 404 CANDIDATE_NOT_FOUND         no candidate of that id in this year
     * 409 CONCURRENT_MODIFICATION     the candidate changed since this version was read
     * 409 EXAM_NOT_EDITABLE           the exam is COMPLETED or CANCELLED
     * 409 CANDIDATE_HAS_RECORDS       the child has a hall entry or a mark in the exam — says how many
     * 400 MISSING_PARAMETER           no ?version=
     * 400 INVALID_PARAMETER           a version that is not a number
     * 409 SCHOOL_NOT_EDITABLE         the school is suspended or closed
     * 409 ACADEMIC_YEAR_NOT_RUNNING   the year is not the one the school is running
     * 400 TENANT_NOT_RESOLVED         no idtoken cookie
     * </pre>
     */
    @DeleteMapping("/exam-candidates/{examCandidateDocsId}")
    public ResponseEntity<Void> remove(@PathVariable String year,
            @PathVariable String examCandidateDocsId, @RequestParam Long version) {

        //! Gate 1 — is the school itself live ---------------------------------------------
        //! Gate 2 — is the school paying --------------------------------------------------
        //! Gate 4 — is this the year the school is running --------------------------------
        School school = currentSchool.require();
        gate.requireActiveSchool(school);
        gate.requireUsableSubscription(school);
        gate.requireYearMarkedAsRunning(school, year);

        examCandidateService.removeCandidate(year, examCandidateDocsId, version);
        return ResponseEntity.noContent().build();
    }
}
