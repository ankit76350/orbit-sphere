package com.orbitastra.backend.dto.academics.reportcard.response;

import java.time.Instant;
import java.util.List;

/**
 * What examination #34 answers: how many cards were published and ranked, and the section's cards
 * as they now are — the same rows #30 lists.
 */
public record ReportCardsPublishedResponse(

        String termDocsId,

        String termName,

        String classDocsId,

        String className,

        String sectionNo,

        /** How many cards this call published. */
        int publishedCount,

        /** How many published cards in the section the ranks were worked out over. */
        int rankedStudentCount,

        Instant publishedAt,

        /** Every child's latest card in the section, in roll order, after publishing. */
        List<ReportCardListResponse.Row> cards,

        String nextStep) {
}
