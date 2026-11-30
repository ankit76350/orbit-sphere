package com.orbitastra.backend.services.academics.examination.utils;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.springframework.stereotype.Component;

import com.orbitastra.backend.common.error.exception.ApiException;
import com.orbitastra.backend.dto.academics.reportcard.response.ReportCardListResponse;
import com.orbitastra.backend.models.academics.examination.ReportCard;
import com.orbitastra.backend.models.academics.structure.AcademicTerm;
import com.orbitastra.backend.models.academics.structure.SchoolClass;
import com.orbitastra.backend.models.core.School;
import com.orbitastra.backend.models.student.enums.AcademicRecordStatus;
import com.orbitastra.backend.models.student.Student;
import com.orbitastra.backend.models.student.StudentAcademicRecord;
import com.orbitastra.backend.repositories.academics.academicterm.AcademicTermRepository;
import com.orbitastra.backend.repositories.academics.reportcard.ReportCardRepository;
import com.orbitastra.backend.repositories.academics.schoolclass.SchoolClassRepository;
import com.orbitastra.backend.repositories.student.academicrecord.StudentAcademicRecordRepository;
import com.orbitastra.backend.repositories.student.student.StudentRepository;

import com.orbitastra.backend.services.academics.attendance.utils.AttendanceServiceUtils;

import lombok.RequiredArgsConstructor;

/**
 * What the report-card endpoints share. A method here never calls another method here.
 */
@Component
@RequiredArgsConstructor
public class ReportCardServiceUtils {

    private final AcademicTermRepository academicTerms;
    private final StudentRepository students;
    private final StudentAcademicRecordRepository academicRecords;
    private final SchoolClassRepository schoolClasses;
    private final ReportCardRepository reportCards;

    /**
     * Whose card it is: the term, the child, the placement they hold on the term's last day, and
     * that placement's class.
     */
    public record CardOwner(AcademicTerm term, Student student, StudentAcademicRecord record,
            SchoolClass schoolClass) {
    }

    /**
     * The term, and whose card it is — the student record in the path, which must be this year's and
     * not cancelled. The card goes to that record's class and section, with its roll number.
     *
     * Used by:
     * - ReportCardService.draftCard()
     * - ReportCardService.saveCard()
     */
    public CardOwner ownerOf(School school, String academicYear, String termDocsId, String studentAcademicRecordDocsId) {
        // TODO: read academic term
        AcademicTerm term = academicTerms.findByIdAndSchoolIdAndAcademicYear(termDocsId, school.getId(), academicYear)
                .orElseThrow(() -> ApiException.notFound("TERM_NOT_FOUND",
                        "No term with id '" + termDocsId + "' in '" + academicYear + "'."));

        // TODO: read student academic record
        StudentAcademicRecord record = academicRecords.findByIdAndSchoolId(studentAcademicRecordDocsId, school.getId())
                .filter(one -> academicYear.equals(one.getAcademicYear()))
                .orElseThrow(() -> ApiException.notFound("STUDENT_RECORD_NOT_FOUND",
                        "No student record with id '" + studentAcademicRecordDocsId + "' in '" + academicYear + "'."));
        if (record.getStatus() == AcademicRecordStatus.CANCELLED) {
            throw ApiException.conflict("STUDENT_RECORD_CANCELLED",
                    "This student record was cancelled, so no card can be made on it.");
        }

        // TODO: read student
        Student student = students.findByIdAndSchoolId(record.getStudentDocsId(), school.getId())
                .orElseThrow(() -> ApiException.notFound("STUDENT_NOT_FOUND",
                        "The student of this record is missing."));

        // TODO: read school class
        SchoolClass schoolClass = schoolClasses
                .findByIdAndSchoolIdAndAcademicYear(record.getClassDocsId(), school.getId(), academicYear)
                .orElseThrow(() -> ApiException.notFound("CLASS_NOT_FOUND",
                        "The class of this student record is missing."));

        return new CardOwner(term, student, record, schoolClass);
    }

    /**
     * The latest version of each child's card in one section for one term — every version is read,
     * and only the highest of each child is kept.
     *
     * Used by:
     * - ReportCardService.listCards()
     * - ReportCardService.publishCards()
     */
    public List<ReportCard> latestCardsOfSection(School school, String academicYear, String termDocsId,
            String classDocsId, String sectionNo) {
        // TODO: read report cards (this section, this term)
        List<ReportCard> every = reportCards.findBySchoolIdAndAcademicYearAndTermDocsIdAndClassDocsIdAndSectionNo(
                school.getId(), academicYear, termDocsId, classDocsId, sectionNo);
        Map<String, ReportCard> latestByChild = new LinkedHashMap<>();
        for (ReportCard one : every) {
            latestByChild.merge(one.getStudentDocsId(), one,
                    (kept, other) -> other.getReportVersion() > kept.getReportVersion() ? other : kept);
        }
        return new ArrayList<>(latestByChild.values());
    }

    /**
     * One short row per card, with the child's name and admission number, in roll order.
     *
     * Used by:
     * - ReportCardService.listCards()
     * - ReportCardService.publishCards()
     */
    public List<ReportCardListResponse.Row> rowsOf(School school, List<ReportCard> cards) {
        Map<String, Student> childById = new LinkedHashMap<>();
        if (!cards.isEmpty()) {
            // TODO: read students (the cards' children)
            for (Student one : students.findBySchoolIdAndIdIn(school.getId(),
                    cards.stream().map(ReportCard::getStudentDocsId).toList())) {
                childById.put(one.getId(), one);
            }
        }
        return cards.stream()
                .map(card -> {
                    Student child = childById.get(card.getStudentDocsId());
                    return new ReportCardListResponse.Row(card.getId(), card.getStudentDocsId(),
                            child == null ? null : child.getFullName(), child == null ? null : child.getAdmissionNo(),
                            card.getStudentAcademicRecordDocsId(), card.getRollNo(), card.getReportVersion(),
                            card.getStatus(), card.getTotalObtainedMarks(), card.getTotalMaximumMarks(),
                            card.getOverallPercentage(), card.getOverallGradeCode(), card.getResultStatus(),
                            card.getClassRank(), card.getRankedStudentCount(), card.getVersion());
                })
                .sorted(Comparator.comparing(ReportCardListResponse.Row::rollNo, AttendanceServiceUtils.ROLL_ORDER)
                        .thenComparing(ReportCardListResponse.Row::fullName,
                                Comparator.nullsLast(String::compareToIgnoreCase)))
                .toList();
    }

    /**
     * One term of this year by its id — or 404 when there is no such term.
     *
     * Used by:
     * - ReportCardService.listCards()
     * - ReportCardService.publishCards()
     * - ReportCardService.reviewCard()
     */
    public AcademicTerm termOf(School school, String academicYear, String termDocsId) {
        // TODO: read academic term
        return academicTerms.findByIdAndSchoolIdAndAcademicYear(termDocsId, school.getId(), academicYear)
                .orElseThrow(() -> ApiException.notFound("TERM_NOT_FOUND",
                        "No term with id '" + termDocsId + "' in '" + academicYear + "'."));
    }

    /**
     * One card by its id, in this school and this year — or 404 when there is no such card.
     *
     * Used by:
     * - ReportCardService.getCard()
     * - ReportCardService.reviewCard()
     */
    public ReportCard cardOf(School school, String academicYear, String reportCardDocsId) {
        // TODO: read report card
        return reportCards.findByIdAndSchoolIdAndAcademicYear(reportCardDocsId, school.getId(), academicYear)
                .orElseThrow(() -> ApiException.notFound("REPORT_CARD_NOT_FOUND",
                        "No report card with id '" + reportCardDocsId + "' in '" + academicYear + "'."));
    }

    /**
     * The child's latest card for the term — the highest version — or null when there is none.
     *
     * Used by:
     * - ReportCardService.draftCard()
     * - ReportCardService.saveCard()
     */
    public ReportCard latestCardOf(School school, String academicYear, String termDocsId, String studentDocsId) {
        // TODO: read report cards (this child, this term)
        return reportCards.findBySchoolIdAndAcademicYearAndTermDocsIdAndStudentDocsIdIn(school.getId(),
                academicYear, termDocsId, List.of(studentDocsId)).stream()
                .max(Comparator.comparing(ReportCard::getReportVersion))
                .orElse(null);
    }
}
