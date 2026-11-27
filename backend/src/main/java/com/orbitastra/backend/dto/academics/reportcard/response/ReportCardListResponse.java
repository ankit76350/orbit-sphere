package com.orbitastra.backend.dto.academics.reportcard.response;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;

import com.orbitastra.backend.models.academics.examination.enums.ReportCardStatus;
import com.orbitastra.backend.models.academics.examination.enums.ResultStatus;

/**
 * What examination #30 answers: one section's report cards for one term, the latest version of
 * each child's card, in roll order. The counts are taken before the status filter, so
 * "3 still DRAFT of 40" reads right while only the drafts are listed.
 */
public record ReportCardListResponse(

        String termDocsId,

        String termName,

        String classDocsId,

        String className,

        String sectionNo,

        /** How many children in the section have a card for the term. */
        int total,

        /** How many cards are in each status. Every status is listed, zero included. */
        Map<String, Long> byStatus,

        /** How many rows are in {@code cards}, after the status filter. */
        int listedCount,

        List<Row> cards) {

    /** One child's latest card, in short — #31 reads it in full. */
    public record Row(
            String reportCardDocsId,
            String studentDocsId,
            String fullName,
            String admissionNo,
            String studentAcademicRecordDocsId,
            String rollNo,
            Integer reportVersion,
            ReportCardStatus status,
            BigDecimal totalObtainedMarks,
            BigDecimal totalMaximumMarks,
            BigDecimal overallPercentage,
            String overallGradeCode,
            ResultStatus resultStatus,
            Integer classRank,
            Integer rankedStudentCount,
            /** For the next write to this card. */
            Long version) {
    }
}
