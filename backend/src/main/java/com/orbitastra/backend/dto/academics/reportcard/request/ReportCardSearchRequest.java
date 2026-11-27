package com.orbitastra.backend.dto.academics.reportcard.request;

import com.orbitastra.backend.models.academics.examination.enums.ReportCardStatus;

import jakarta.validation.constraints.NotBlank;

/**
 * The filters examination #30 takes, from the query string. One section's cards for one term, so
 * the term, class and section are all required. A status that does not exist is a 400.
 *
 * @param termDocsId  the term. Required.
 * @param classDocsId the class. Required.
 * @param sectionNo   the section, any case. Required.
 * @param status      only cards whose latest version is DRAFT, REVIEWED, PUBLISHED or REVOKED.
 */
public record ReportCardSearchRequest(
        @NotBlank String termDocsId,
        @NotBlank String classDocsId,
        @NotBlank String sectionNo,
        ReportCardStatus status) {
}
