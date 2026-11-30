package com.orbitastra.backend.dto.academics.reportcard.request;

import jakarta.validation.constraints.NotBlank;

/**
 * What examination #34 needs: the section whose reviewed cards for the term are published together.
 *
 * @param termDocsId  the term. Required.
 * @param classDocsId the class. Required.
 * @param sectionNo   the section, any case. Required.
 */
public record ReportCardPublishRequest(
        @NotBlank String termDocsId,
        @NotBlank String classDocsId,
        @NotBlank String sectionNo) {
}
