package com.orbitastra.backend.controllers.finance;

import java.net.URI;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.orbitastra.backend.common.access.ActionGate;
import com.orbitastra.backend.common.current.CurrentSchoolResolver;
import com.orbitastra.backend.common.web.PageResponse;
import com.orbitastra.backend.dto.finance.feestructure.request.FeeStructureCreateRequest;
import com.orbitastra.backend.dto.finance.feestructure.request.FeeStructureSearchRequest;
import com.orbitastra.backend.dto.finance.feestructure.response.FeeStructureResponse;
import com.orbitastra.backend.dto.finance.feestructure.response.FeeStructureRowResponse;
import com.orbitastra.backend.models.core.School;
import com.orbitastra.backend.services.finance.FeeStructureService;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;

/**
 * What one class pays in one year, and when. Finance endpoints #5 to #11 of the plan in this
 * package's README; #5 to #7 are built.
 *
 * <p><b>School surface only.</b> The school comes from the sign-in ({@link CurrentSchoolResolver}),
 * never from the URL. <b>Under the year</b>: a structure is a year's, so the year is in the path.
 *
 * <p><b>Gates 1 and 2 on every write, no gate 4.</b> A school sets next year's fees before the
 * year starts, so the year in the path only has to exist (404 otherwise); it need not be the one
 * the school is running.
 *
 * <p><b>No role check yet</b>: in phase 1 any active member of the school can do this.
 */
@RestController
@RequiredArgsConstructor
@RequestMapping("/schools/current/academic-years/{year}/fee-structures")
public class FeeStructureController {

    private final FeeStructureService feeStructureService;
    private final CurrentSchoolResolver currentSchool;
    private final ActionGate gate;

    /**
     * Endpoint #5 — make a draft: code, name, class (or every class), the lines (fee head and
     * amount) and the parts (label, due date, share or fixed amount).
     */
    @PostMapping
    public ResponseEntity<FeeStructureResponse> createFeeStructure(@PathVariable String year,
            @Valid @RequestBody FeeStructureCreateRequest request) {

        //! Gate 1 — is the school itself live ---------------------------------------------
        //! Gate 2 — is the school paying --------------------------------------------------
        //! No gate 4: next year's fees are set before the year starts. The service answers 404
        //! for a year that does not exist.
        School school = currentSchool.require();
        gate.requireActiveSchool(school);
        gate.requireUsableSubscription(school);

        FeeStructureResponse response = feeStructureService.createFeeStructure(school, year, request);

        //! The document id, not the code: #7 reads a structure by its id.
        return ResponseEntity
                .created(URI.create("/schools/current/academic-years/" + year.trim() + "/fee-structures/"
                        + response.feeStructureDocsId()))
                .body(response);
    }

    /**
     * Endpoint #6 — the year's fee structures, by code then newest first, filtered by class, by
     * status and by a word in the name or code. One page at a time.
     *
     * <p><b>No gate runs on a read</b>: a suspended or unpaid school can still see its own plans.
     */
    @GetMapping
    public ResponseEntity<PageResponse<FeeStructureRowResponse>> listFeeStructures(@PathVariable String year,
            FeeStructureSearchRequest request) {
        School school = currentSchool.require();
        return ResponseEntity.ok(feeStructureService.listFeeStructures(school, year, request));
    }

    /**
     * Endpoint #7 — one fee structure in full: the plan, each line with its fee head, and each
     * part with how many bills it has made.
     *
     * <p><b>No gate runs on a read.</b> Looked up with the school and the year, so another
     * school's or another year's id is a 404.
     */
    @GetMapping("/{feeStructureDocsId}")
    public ResponseEntity<FeeStructureResponse> getFeeStructure(@PathVariable String year,
            @PathVariable String feeStructureDocsId) {
        School school = currentSchool.require();
        return ResponseEntity.ok(feeStructureService.getFeeStructure(school, year, feeStructureDocsId));
    }
}
