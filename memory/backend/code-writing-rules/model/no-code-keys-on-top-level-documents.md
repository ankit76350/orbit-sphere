---
name: no-code-keys-on-top-level-documents
description: A top-level document is found by its DocsId, with name unique in the year; don't add a *Code business key (termCode, examCode were removed in 2026-10).
metadata:
  type: project
---

# No `…Code` keys on top-level documents

**Decided in October 2026.** `termCode` was removed from `AcademicTerm` and `examCode` from `Exam`
(2026-10-16), and `componentCode` from `ExamSchedule` (2026-10-21).

A top-level document (one with its own collection and `_id`) is found by its **`…DocsId`**. Its `name`
is unique within the school and year, compared without caring about capital letters.

## Why

Nothing joined on those codes. They were one more unique key to keep right, with nothing depending on
them. Other collections already store the document id.

## What it means when writing code

- Do not add an `xxxCode` field to a top-level model, and do not match on one.
- Rows **inside** a document have no id, so their keys stay: `sectionNo`, `subjectCode`,
  `componentName` (a paper's part, such as "Theory").
- Older codes nobody has asked about (`departmentCode`, `leaveTypeCode`, `cycleCode`) stay. Ask the
  owner before removing one.
- The finance codes (`headCode` on a fee head, `structureCode` on a fee structure) are the owner's
  own choice in the finance plan of 2026-12-30: an accountant types and remembers them. They stay,
  and they are never edited ([[a-code-is-never-edited]]).
