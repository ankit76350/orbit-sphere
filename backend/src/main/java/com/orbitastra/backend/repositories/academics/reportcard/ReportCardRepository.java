package com.orbitastra.backend.repositories.academics.reportcard;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

import org.springframework.data.mongodb.repository.MongoRepository;

import com.orbitastra.backend.models.academics.examination.ReportCard;

/**
 * Report cards — one versioned snapshot per child per term.
 *
 * <p>Every query carries {@code schoolId}.
 */
public interface ReportCardRepository extends MongoRepository<ReportCard, String> {

    /** Every version of these children's cards for one term — generate keeps the latest of each. */
    List<ReportCard> findBySchoolIdAndAcademicYearAndTermDocsIdAndStudentDocsIdIn(String schoolId,
            String academicYear, String termDocsId, Collection<String> studentDocsIds);

    /** Every version of every card of one section for one term. The caller keeps the latest of each child. */
    List<ReportCard> findBySchoolIdAndAcademicYearAndTermDocsIdAndClassDocsIdAndSectionNo(String schoolId,
            String academicYear, String termDocsId, String classDocsId, String sectionNo);

    /** One card by its id, only when it belongs to this school and this year. */
    Optional<ReportCard> findByIdAndSchoolIdAndAcademicYear(String id, String schoolId, String academicYear);
}
