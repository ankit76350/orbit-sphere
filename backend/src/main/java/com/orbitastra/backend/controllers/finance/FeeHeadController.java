package com.orbitastra.backend.controllers.finance;

import java.net.URI;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.orbitastra.backend.common.access.ActionGate;
import com.orbitastra.backend.common.current.CurrentSchoolResolver;
import com.orbitastra.backend.common.web.PageResponse;
import com.orbitastra.backend.dto.finance.feehead.request.FeeHeadCreateRequest;
import com.orbitastra.backend.dto.finance.feehead.request.FeeHeadSearchRequest;
import com.orbitastra.backend.dto.finance.feehead.request.FeeHeadUpdateRequest;
import com.orbitastra.backend.dto.finance.feehead.response.FeeHeadResponse;
import com.orbitastra.backend.models.core.School;
import com.orbitastra.backend.services.finance.FeeHeadService;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;

/**
 * The school's list of things it charges for. Finance endpoints #1 to #4 of the plan in this
 * package's README, all built.
 *
 * <p><b>School surface only.</b> The school comes from the sign-in ({@link CurrentSchoolResolver}),
 * never from the URL.
 *
 * <p><b>Gates 1 and 2 on every write, no gate 4</b>: a fee head is not tied to an academic year,
 * so there is no year in the path to ask about.
 *
 * <p><b>No role check yet</b>: in phase 1 any active member of the school can do this.
 */
@RestController
@RequiredArgsConstructor
@RequestMapping("/schools/current")
public class FeeHeadController {

    private final FeeHeadService feeHeadService;
    private final CurrentSchoolResolver currentSchool;
    private final ActionGate gate;

    /**
     * Endpoint #1 — add a fee head: code, name, category, how often, starting amount, tax,
     * refundable, discount allowed.
     */
    @PostMapping("/fee-heads")
    public ResponseEntity<FeeHeadResponse> createFeeHead(@Valid @RequestBody FeeHeadCreateRequest request) {

        //! Gate 1 — is the school itself live ---------------------------------------------
        //! Gate 2 — is the school paying --------------------------------------------------
        //! No gate 4: there is no academic year in this path to ask it about.
        School school = currentSchool.require();
        gate.requireActiveSchool(school);
        gate.requireUsableSubscription(school);

        FeeHeadResponse response = feeHeadService.createFeeHead(school, request);

        //! The document id, not the code: #3 reads a head by its id.
        return ResponseEntity
                .created(URI.create("/schools/current/fee-heads/" + response.feeHeadDocsId()))
                .body(response);
    }

    /**
     * Endpoint #2 — the school's fee heads, in sortOrder, filtered by category, switched on or
     * off, and a word in the name or code. One page at a time.
     *
     * <p><b>No gate runs on a read</b>: a suspended or unpaid school can still see its own list.
     */
    @GetMapping("/fee-heads")
    public ResponseEntity<PageResponse<FeeHeadResponse>> listFeeHeads(FeeHeadSearchRequest request) {
        School school = currentSchool.require();
        return ResponseEntity.ok(feeHeadService.listFeeHeads(school, request));
    }

    /**
     * Endpoint #3 — one fee head, by its document id. 404 for an id that is not one of this
     * school's heads, including another school's. No gate runs on a read.
     */
    @GetMapping("/fee-heads/{feeHeadDocsId}")
    public ResponseEntity<FeeHeadResponse> getFeeHead(@PathVariable String feeHeadDocsId) {
        School school = currentSchool.require();
        return ResponseEntity.ok(feeHeadService.getFeeHead(school, feeHeadDocsId));
    }

    /**
     * Endpoint #4 — edit the name, amount, tax and flags, or switch the head off with
     * {@code active: false}. The code can be changed only while no bill uses it.
     */
    @PatchMapping("/fee-heads/{feeHeadDocsId}")
    public ResponseEntity<FeeHeadResponse> updateFeeHead(@PathVariable String feeHeadDocsId,
            @Valid @RequestBody FeeHeadUpdateRequest request) {

        //! Gate 1 — is the school itself live ---------------------------------------------
        //! Gate 2 — is the school paying --------------------------------------------------
        //! No gate 4: there is no academic year in this path to ask it about.
        School school = currentSchool.require();
        gate.requireActiveSchool(school);
        gate.requireUsableSubscription(school);

        return ResponseEntity.ok(feeHeadService.updateFeeHead(school, feeHeadDocsId, request));
    }
}
