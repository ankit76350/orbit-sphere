# Academics domain model

## Package structure

```text
academics/                every module keeps its own enums/ beside its models
├── structure/
│   ├── SchoolClass.java
│   ├── AcademicTerm.java
│   ├── README.md
│   ├── embedded/
│   │   ├── ClassSection.java
│   │   └── ClassSubject.java
│   └── enums/            SubjectType
├── curriculum/
│   ├── CurriculumDocument.java
│   └── enums/            CurriculumDocumentStatus
├── grading/
│   ├── GradingScheme.java
│   ├── embedded/GradeBand.java
│   └── enums/            GradingScaleType
├── timetable/
│   ├── DailyTimetable.java
│   ├── README.md
│   ├── embedded/TimetableEntry.java
│   └── enums/            TimetableSlotType
├── homework/
│   ├── Homework.java
│   ├── HomeworkSubmission.java
│   └── enums/            HomeworkScope, HomeworkStatus, HomeworkSubmissionStatus
├── attendance/
│   ├── AttendanceSession.java
│   ├── StudentAttendanceRecord.java
│   ├── embedded/AttendanceUnlock.java
│   └── enums/            AttendanceSessionStatus, AttendanceSessionType, AttendanceSource, AttendanceStatus
└── examination/
    ├── Exam.java
    ├── ExamSchedule.java
    ├── ExamCandidate.java
    ├── StudentMark.java
    ├── ReportCard.java
    ├── HolisticProgressCard.java
    ├── README.md
    ├── embedded/         ExamRoomAllocation, ExamCandidateStatusChange, ExamPaperAttendance,
    │                     ReportCardSubjectResult, ReportCardComponentResult,
    │                     DomainAssessment, ParentFeedback
    └── enums/            Exam*, MarkEntryStatus, ReportCardStatus, ResultStatus,
                          HpcLevel, LearningDomain, NepStage
```

All top-level documents extend `SchoolBase`. Every reference lookup must also
include `schoolId`. Every `academicYear` field stores `AcademicYear.name`, such
as `"2026-2027"`; it never stores `AcademicYear.id`.

## Main relationship map

```text
AffiliationProgramme (optional)
└── SchoolClass[] (per AcademicYear.name)
    ├── ClassSection[] (embedded; referenced by sectionNo)
    ├── ClassSubject[] (embedded; referenced by subjectCode)
    ├── CurriculumDocument[] ──> DocumentRecord
    ├── StudentAcademicRecord[]
    ├── Homework[]
    │   └── HomeworkSubmission[] (per student and attempt)
    └── AttendanceSession[]
        └── StudentAttendanceRecord[] (per student)

School + date
└── DailyTimetable (one document)
    └── TimetableEntry[] (all class and section periods for that date)

AcademicYear.name
└── AcademicTerm[] (reporting periods, ordered by sequence)
    └── Exam[] (weightPercent = share of the term)

GradingScheme
├── ClassSubject (optional default scheme)
└── Exam (optional default scheme)
    └── ExamSchedule[] (class/section/subject/component)
        ├── ExamCandidate.papers[] (per candidate: hall presence + answer copy, embedded)
        └── StudentMark[] (per student: evaluated result)

StudentMark[] + attendance summary
└── ReportCard (versioned published snapshot, per AcademicTerm)
    └── ReportCardSubjectResult[] (embedded)
        └── ReportCardComponentResult[] (embedded)
```

## Structure

`SchoolClass` is the only top-level structure collection. Its bounded
`ClassSection` and `ClassSubject` lists are embedded. This keeps class setup
simple and allows the class, its sections, subjects, and teacher assignments to
be created or loaded in one operation.

`StudentAcademicRecord.classDocsId` references `SchoolClass.id` and
`StudentAcademicRecord.sectionNo` references an embedded
`SchoolClass.sections[].sectionNo`. Other academic documents use
`subjectCode` and `sectionNo`; embedded records do not have MongoDB document
IDs. Services must keep those codes unique inside a class and must not rename a
code after dependent records exist.

For a class-wide subject, `ClassSubject.sectionNo` is null. When different
sections have different teachers, repeat that subject with the appropriate
section code and teacher list. Services must enforce uniqueness of
`(subjectCode, sectionNo)` inside one SchoolClass.

A subject is class-wide **or** per-section, never both. Repeating a subject
means repeating it for *each* section, not adding one section beside a
class-wide row: a section studies its own rows plus the class's, so a mixture
gives that section the subject twice with no defined precedence. Endpoint #22
refuses the mixture in both directions with `SUBJECT_ASSIGNMENT_CONFLICT`.
Settled 2026-09-11; relaxing it needs a precedence rule, not a deletion.

`AcademicTerm` is the second structure collection. It defines the reporting
periods of one academic year and replaces the earlier free-text
`reportingPeriodName` on `Exam` and `ReportCard`. Referencing a term by
`termDocsId` means a renamed term cannot orphan the exams and report cards that
belong to it, and it gives weighting a home. Terms are ordered by `sequence`, and
`resultsLocked` blocks result changes for one period while
`AcademicYear.resultsLocked` remains the year-wide override.

## Curriculum documents and grading

`CurriculumDocument` is a lightweight publishing record created by a school
department for one `classDocsId` and embedded `subjectCode`. It stores the
academic year, department, title, document version, and draft/published state.

The actual PDF, image, DOCX, or other file is stored in object storage through
`DocumentRecord`; MongoDB stores only `documentDocsId`. A revised file creates
the next `documentVersion`. Publish the new version and archive the old version
instead of overwriting historical curriculum files.

`GradingScheme` embeds a small ordered list of `GradeBand` values. Services must
reject overlapping bands, gaps that are not intentional, invalid boundaries,
and changes to a scheme already used for published results. Create a new scheme
version instead of rewriting historical grading rules.

## Timetable

`DailyTimetable` is the complete timetable of one school for one calendar date.
Its embedded entries contain every class and section period for that day. The
unique `schoolId + date` index guarantees that a school cannot have two daily
timetable documents for the same date. Holidays and weekly offs do not require
a document.

An entry has its own service-generated MongoDB ObjectId stored as `_id`, allowing one embedded period
to be updated with MongoDB array filters. A teacher substitution is handled by
changing that date's entry, so a separate substitution collection is not used.
The inherited optimistic-lock version prevents concurrent whole-document edits
from silently overwriting each other.

Services must validate unique embedded entry ObjectIds, class and section ownership, subject
and teacher assignments, time ordering, and overlapping periods before saving
the complete daily document. Atomic array-update, optimistic-lock, validation,
and BSON-size requirements are defined in `timetable/README.md` and must be
followed when the new repository and service are implemented.

## Which room a lesson happens in

Added on 2026-08-21. The room is a [`Room`](../room/README.md) — named `FacilityResource` in a
`facilities` package until 2026-10-21.

`TimetableEntry.roomDocsId` and `ExamSchedule.rooms[].roomDocsId` both link to
[`Room`](../room/Room.java). The exam field was already there
under the name `roomResourceDocsId`; it became `facilityResourceDocsId` and, on 2026-10-21,
`roomDocsId` — so the name says which collection, like every other link in the system.

**Rooms are optional and that is deliberate.** In most Indian schools a section has one
classroom all day and the timetable moves teachers, not children. A null room is the normal
case.

The field earns its place on the periods that break that pattern — the physics practical, games
in the hall, computing in the computer room. **Those are exactly the periods where two sections
get sent to the same place at the same time,** and where nobody finds out until thirty children
are standing in a corridor.

So three checks belong to the services in this package:

1. **Two entries may not hold one room at overlapping times on one date.** Two sections in one
   lab in the same period is the ordinary version of this failure.
2. **A section must fit.** `Room.capacity` against the section's strength. Seating
   forty-five in a room that holds thirty-six is only visible on the day otherwise.
3. **The room must be usable.** A lesson or a paper allocated to a resource whose status is
   `UNDER_MAINTENANCE` or `CLOSED` is refused rather than warned about.

There are no room bookings — the `room` package holds only rooms — so the timetable
and the datesheet are the only two things that can hold a room.

## Homework

`Homework` stores assignment instructions and targeting. `HomeworkSubmission`
stores one student's numbered attempt. Submission counts are calculated with a
count query and are not persisted on `Homework`. Files reference private
`DocumentRecord.id` values; URLs are never stored.

For `HomeworkScope.SELECTED_STUDENTS`, `targetStudentDocsIds` contains the small
selected set. Class and section assignments use `classDocsId` and `sectionNo`
and do not copy an entire roster into the homework document.

## Attendance

`AttendanceSession` is the register header for daily or period attendance.
`StudentAttendanceRecord` is one student row. This split allows concurrent
updates and efficient student history without growing a single class document.

The student row stores both `attendanceSessionDocsId` and
`studentAcademicRecordDocsId`. Services must copy `attendanceDate` and
`academicYear` from the session, obtain the student from the academic record,
and reject students outside that session's class/section. Locking a session and
making final row changes should be transactional. Staff attendance and hostel
night roll calls belong to their own people and hostel modules.

A period attendance session links to the **day's** `DailyTimetable.id` through
`timetableDocsId`. The period itself is the entry in that day with the session's
`classDocsId`, `sectionNo` and `periodCode` — a period code is unique within a
section's day. The subject is not copied onto the session; it is the entry's. A
daily session has no `timetableDocsId`.

**Decided 2026-10-15**, reversing the 2026-09-16 note that said no link to the
day's document was needed (because `schoolId + attendanceDate` finds it). The
link was chosen anyway, with the period found by its code rather than its entry
`_id`. Because the period code is now how a session finds its period, timetable
#4 refuses to change the code of a period a session uses, and #5 refuses to
remove one.

A locked session that is unlocked again keeps the reason in `unlocks` — a list of
`AttendanceUnlock` (reason, when, by whom, and the lock it undid), oldest first,
so every re-opening of a final register stays explained (added 2026-10-15).

## Examinations and report cards

`Exam` is the overall examination and belongs to one `AcademicTerm`.
`ExamSchedule` is one class/section subject component, such as theory or
practical. Its `sectionNo` is required: one row per section keeps the uniqueness
key meaningful and lets each section carry its own date, rooms, and invigilators —
the rooms being `rooms[]`, each a `roomDocsId` with its seats and invigilators, linking to
[`Room`](../room/Room.java) and is checked for clashes against
both the timetable and other papers. See **Which room a lesson happens in** above.

Each schedule owns two student-level collections at the same grain:

- `ExamCandidate.papers` is the examination-hall register, embedded in the
  candidate. Each entry records whether the student appeared at one paper and
  which answer copy was issued, so `ExamSchedule` is its header exactly as
  `AttendanceSession` is for `StudentAttendanceRecord`. Only a candidate can
  have one.
- `StudentMark` is the evaluated result. The schedule owns maximum and passing
  marks; the mark stores the awarded value, any `graceMarks` adjustment, and the
  participation state.

They are separate because an invigilator writes one during the exam and an
evaluator writes the other days later. That split also enables blind evaluation:
`answerCopyNo` lives only on the attendance row, so marks can be entered against
a copy number and the service resolves the student.

`answerCopyNo` is unique within one `Exam`, which prevents the same physical
booklet being recorded for two students. Supplementary booklets go in
`additionalAnswerCopyNos` and must be checked by the service, since a MongoDB
unique index cannot span both fields.

`ReportCard` is a versioned snapshot for one `AcademicTerm`, generated from
selected exams, grading rules, and attendance. It must remain reprintable years
later without reading any other collection, so it copies in the term name, class
name, section, roll number, grading scheme, attendance day counts, rank, and the
per-component breakdown. Once published, do not recalculate it in place. A
correction creates the next `reportVersion`; the generated PDF, if any, is a
`DocumentRecord` reference.

Weighting has two levels only: `Exam.weightPercent` inside a term and
`AcademicTerm.weightPercent` inside the year. Both are optional and null means
raw aggregation.

Mark submission, locking, publication, report generation, and report
publication require transactions or idempotent workflows. The service must
respect both `AcademicYear.resultsLocked` and `AcademicTerm.resultsLocked`.

The full contract, including copy-number rules, attendance/marks agreement, lock
ordering, and snapshot obligations, is in `examination/README.md`.

## Mapping from the reference models

- `CourseOffering`, standalone subjects, and standalone sections became
  embedded `ClassSubject` and `ClassSection` values inside `SchoolClass`.
- `ScheduleDefinition`, `ScheduleOccurrence`, and `SubstitutionAssignment` were
  replaced by one date-specific `DailyTimetable` containing embedded entries.
- `LearningActivity` and `LearnerSubmission` are represented by `Homework` and
  `HomeworkSubmission` for the current ERP scope.
- `AttendanceSession` and `StudentAttendanceRecord` were retained with school
  tenancy and `AcademicYear.name` conventions.
- `AssessmentSession` was separated into `Exam` and `ExamSchedule`.
- `AssessmentAttempt`, `GradebookRecord`, and the old `AcademicResult` were
  consolidated into `StudentMark`, while published summaries use `ReportCard`.
- The old `Exam`/`ExamMarksSheet` pair embedded the datesheet and every student
  mark in one document. That became `ExamSchedule` plus per-student
  hall attendance (now embedded in `ExamCandidate`) and `StudentMark` rows, and answer-copy accountability was
  added, which the reference models did not cover at all.
- `CurriculumFramework`, `CurriculumUnit`, and `LearningOutcome` were replaced
  by one document-driven `CurriculumDocument`. `ReportCard` was retained in a
  simplified form.

## Intentionally deferred or moved

- `AssessmentBankItem`: defer until a question-bank and online-exam module is
  designed.
- `AccommodationPlan`: belongs to a future student inclusion/support module.
- `ScheduleConstraint`: add later with automated/AI timetable generation.
- Generic LMS activities, discussions, plagiarism checks, rubrics, and virtual
  classes: design in a future learning/LMS module; homework remains here.
- `MedicalRecord`: moved out of academics; design it in the health module.
- `DisciplineLog`: moved out of academics; design it in the conduct module.
- Promotion/rollover does not need a duplicate result model. It closes the old
  `StudentAcademicRecord`, creates the next year's record, and updates
  `Student.currentAcademicRecordDocsId` transactionally. Add a separate batch
  audit model only when the rollover workflow is implemented.

## Validation responsibility

Models contain only essential persistence requirements. DTOs and services must
validate tenant ownership, immutable academic-year names, date/time ordering,
class-section-code and subject-code relationships, teacher assignments, timetable collisions,
homework targeting, score ranges, grading bands, state transitions, publication
authorization, and cross-document consistency.
