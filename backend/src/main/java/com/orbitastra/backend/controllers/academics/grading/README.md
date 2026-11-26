# controllers/academics/grading — API plan

**7 of 9 endpoints are built — #1 and #3 to #8. #2 and #9 are not built yet.**

A school can define a rulebook and its bands in one
write, with the band set validated as a set and gaps reported rather than refused; read back its
schemes filtered by scale, state and name; and open one to check its boundaries.

Everything else below is the full set of endpoints the grading feature needs, written
before any of them, so they can be built and reviewed one at a time — the same way
[`controllers/core`](../../core/README.md), [`controllers/plans`](../../plans/README.md) and
[`controllers/academics/structure`](../structure/README.md) were done.

Built endpoints will be marked **built** in the `#` column. Anything unmarked does not exist yet,
and a request to it returns a 404.

Mirrors [`models/academics/grading`](../../../models/academics/grading), whose README already
states the rules: *"Services must reject overlapping bands, gaps that are not intentional, invalid
boundaries, and changes to a scheme already used for published results."* **These endpoints
enforce that sentence.** Two things in it are not yet decidable and are open items below.

> **Two blockers were settled before writing this — 2026-09-13.**
>
> **1.** `GradingScheme` had a unique index on `schemeCode`, a field it never declared and which
> appeared **nowhere else in the project**. MongoDB indexes a missing field as null, so the index
> read `{schoolId, null, schemeVersion}` — one version string per school, making "CBSE Percentage"
> 2026.1 and "IB Points" 2026.1 mutually exclusive for no reason a caller could work out. It is
> now `school_grading_name_version_uniq`. See [open item 1](#1-schemecode-did-not-exist--settled-2026-09-13).
>
> **2.** `GradeBand.minimumValue` and `maximumValue` were `@NotNull`, which left
> `GradingScaleType.DESCRIPTOR` impossible to store: a descriptor scheme had to invent numbers for
> fields nothing reads. Both are nullable now, and which schemes may omit them is a service rule.
> See [open item 2](#2-descriptor-could-not-be-stored--settled-2026-09-13).

> **Five defects found in review — 2026-09-16.** The band arithmetic, the tenant scoping and the
> reference guard were all correct; these were the edges around them.
>
> **1. The key was case-sensitive, so one rulebook could split in two.** `name` is *half the unique
> key* rather than a label — the versions of one rulebook are found by carrying the identical name
> — yet "CBSE" 2026.1 and "cbse" 2026.1 were both accepted as unrelated schemes. That is exactly
> the harm [open item 4](#4-name-is-a-key-so-there-can-be-no-rename) protects against, arriving
> through a route nothing was checking. The check is now
> `existsBySchoolIdAndNameIgnoreCaseAndSchemeVersionIgnoreCase` — **stricter than the index, which
> stays case-sensitive**: a check that refuses more than the index is safe, the reverse is the bug.
> #3 compares ignore-case too, so renaming "CBSE" to "cbse" is still allowed rather than colliding
> with itself.
>
> **2. `GradingScaleType` was refused in its own lower case, on both boundaries.**
> `?scaleType=percentage` was a `400` and so was `"scaleType": "percentage"` in a body — the enum
> had no `@JsonCreator` and no converter in `EnumQueryParamConfig`. That is the project rule in
> `memory/backend/code-writing-rules/dto/closed-sets-use-the-existing-enums.md`, and the same
> defect `nationalityCode` had a day earlier. Both boundaries now accept either spelling and refuse
> anything else by naming the three that exist.
>
> **3. A grade point could be negative.** `gradePoint` was unbounded, so a band worth `-5` was a
> `201` — and a CGPA is an average of these. `@DecimalMin("0")` now; zero stays legal, because a
> failing band worth nothing is how most point scales express a fail. The ceiling stays open: a
> grade point is not measured against `maximumValue`.
>
> **4. Two people editing one scheme got a `500`.** Measured at **seven of eight** simultaneous
> `PATCH`es. Every write here is `@Transactional`, so the second transaction gets MongoDB's
> **WriteConflict (112)** — which Mongo itself labels `TransientTransactionError`, meaning *retry*.
> Nothing handled it, so it answered "something went wrong on our side, nothing about the request
> needs changing", and both halves of that were wrong. Now `409 CONCURRENT_MODIFICATION`. **This
> fix is in the shared `GlobalExceptionHandler` and therefore applies to every module**, and only
> to transient errors — a genuine integrity violation is still a 500, because retrying that would
> loop.
>
> **5. The docs contradicted the code in three places.** The controller javadoc said "there is no
> `PATCH`" directly above `@PatchMapping`; #1 and #7 told every caller in their response body that
> "name and version cannot be changed", which #3 had made false; and all eight `Used by:` notes in
> `GradingHelper` and `GradingSchemeServiceUtils` omitted `updateScheme()`, which calls every one
> of them. The response ones matter most — they are wrong at runtime, not just in source.
>
> **Regression cover.** This module had **no** end-to-end suite; it now has one, at 109 checks,
> and five mutations confirm it catches each fix above rather than passing on the old code.

---

## What this module is

**The school's rulebook for turning a mark into a grade.** A teacher enters `94`. Whether that is
an `A1`, a `7`, or "Outstanding" is not something the number says — it is something the school
decides once and every exam, mark and report card then reads.

```text
GradingScheme  "CBSE Percentage Grading"  v2026.1  PERCENTAGE  max 100
  |
  └── gradeBands[]            ordered, non-overlapping, inside the max
        A1   91..100   point 10   "Outstanding"        passed
        A2   81..90    point  9   "Excellent"          passed
        B1   71..80    point  8   "Very Good"          passed
        ...
        E     0..32    point  0   "Needs Improvement"  FAILED
```

One document and one embedded type:

| Document | Collection | What it holds |
|---|---|---|
| [`GradingScheme`](../../../models/academics/grading/GradingScheme.java) | [`grading_schemes`](../../../models/academics/grading/GradingScheme.java) | one version of one rulebook — the scale, its ceiling, and its bands |
| [`GradeBand`](../../../models/academics/grading/embedded/GradeBand.java) | *embedded* in [`grading_schemes`](../../../models/academics/grading/GradingScheme.java) | one band, identified by `gradeCode` within its scheme |

**A band is embedded because it has no life outside its scheme.** Nothing anywhere stores a
`gradeCode` as a reference — a report card snapshots the grade it printed, it does not point at
the band that produced it. Compare `ClassSection`, embedded for the same reason, and contrast
`AcademicTerm`, which is a document precisely because six things reference it.

### Why there is no academicYear here

Every other document in `models/academics` carries one. A scheme deliberately does not, and that
is the single most important thing about this module:

**A rulebook outlives a year.** A school does not re-enter its grade boundaries every April. The
same `CBSE Percentage Grading v2026.1` grades exams in 2026-2027 and 2027-2028, and a report card
issued in either year must reprint identically five years later. Scoping a scheme to a year would
force a copy per year and make "which A1 was this?" a question with as many answers as there are
years.

**`schemeVersion` is what changes instead of the year.** It moves when the *rules* move, not when
the calendar does.

## What this module is not

- **Not marks, exams or report cards.** Those are `models/academics/examination`, which has no
  endpoints at all. This module defines the rules; that one applies them.
- **Not "what grade did this student get".** Nothing here knows about a student. #8 converts a
  number to a band, and that is arithmetic against a stored table, not a student record.
- **Not curriculum documents**, though `models/academics/README.md` discusses the two together.
  A `CurriculumDocument` is a file-publishing record and shares nothing with this but a paragraph.

---

## One surface, and why

| Surface | Base path | Who is calling | Tenant comes from |
|---|---|---|---|
| **School** | `/schools/current/grading-schemes/…` | the school itself | `CurrentSchoolResolver`, never the URL |

**There is no platform surface, and there must not be one.** Where a school draws the line between
A1 and A2 is the school's own academic policy. No operator of ours should be setting it, for the
same reason `controllers/core` gives no platform surface for academic years.

**And no `{year}` segment**, unlike every path in [`controllers/academics/structure`](../structure/README.md).
See [above](#why-there-is-no-academicyear-here). A shorter path than that module's, and for a
reason rather than by accident:

```text
/schools/current/grading-schemes/6aa29f6d5fb6199794c87e87/resolve?value=94
                                 ^^^^^^^^^^^^^^^^^^^^^^^^         ^^
                                 the scheme id                    the mark
```

### Addressed by id, and keyed by name + version

The rule this project settled on 2026-09-10 is *use whatever other collections already store* —
and three of them store `gradingSchemeDocsId`:

| Thing | Referenced by | Addressed in the URL by |
|---|---|---|
| a grading scheme | `gradingSchemeDocsId`, in **3** places — [`ClassSubject`](../../../models/academics/structure/embedded/ClassSubject.java), [`Exam`](../../../models/academics/examination/Exam.java), [`ReportCard`](../../../models/academics/examination/ReportCard.java) | its **id** |
| a grade band | nothing — a report card snapshots the grade, not the band | `gradeCode`, within its scheme |

**But the unique key is `name` + `schemeVersion`**, and those two are not the same job:

| | what it does | may it change? |
|---|---|---|
| `_id` | what other documents point at | never — it is the identity |
| `name` + `schemeVersion` | what a *person* identifies the rulebook by, and what the unique index enforces | **no — see below** |

**Which means a scheme cannot be renamed, and that is a real cost.** A class and a term are both
addressed by id *and* freely renameable, because nothing joins on their names. A scheme is
addressed by id but its name is half its unique key, so renaming one makes it stop looking like a
version of its own earlier self. **There is deliberately no rename endpoint**, and one must not be
added without first moving the index off `name`. See
[open item 4](#4-name-is-a-key-so-there-can-be-no-rename).

---

## Numbers in messages

The date rule from the other modules does not apply — a scheme has no dates. The equivalent rule
here is about **decimals**, and it matters more than it looks.

```
in a field   "minimumValue": 91.00
in a message "... A1 covers 91 to 100, so 90.5 falls in the gap below it."
```

Every numeric field is `BigDecimal` stored as `DECIMAL128`, never `double`. A boundary of `91.00`
that arrives back as `90.99999999` is a student on the wrong side of a grade line, and floating
point makes that a matter of luck. Messages print through `stripTrailingZeros().toPlainString()`
so `91.00` reads as `91` and `7.50` reads as `7.5` — the same helper
[`AcademicsHelper`](../../../services/academics/structure/helper/AcademicsHelper.java) added for term
weights on 2026-09-12.

---

## Which gates every endpoint runs

[`ActionGate`](../../../common/access/ActionGate.java), the same pattern as everywhere else:

| | Gates |
|---|---|
| every **write** below | 1 school is live · 2 school is paying |
| every **read** below | none — looking at a rulebook is not an action on it |

Called in the controller under their `//! Gate N — …` banners, never in the service.

**Gate 4 is not used here, and it is not a judgement call.** Gate 4 asks whether *a named academic
year* is the school's working year. There is no year in any of these paths, so there is nothing to
ask it about. Applying it would mean inventing a year the request never mentioned.

**Which makes this the one academics module a school can still configure after ending a year.**
[`controllers/core`](../../core/README.md) documents the freeze that `POST .../end` creates:
holidays, enrollment and result locks all stop answering. Grading schemes keep working, because
they were never scoped to the year that ended — and they have to, since correcting a 2026 report
card means reading the 2026 scheme.

---

# The endpoints

Numbered straight through, 1 to 9. **A number is never reused for a different endpoint** — these
get referenced from the service, the API catalogue and the Postman collection. Grouped only so the
list is readable. Every path below is relative to **`/schools/current/grading-schemes`**.

**What the marker in the `#` column means**, the same four words [`controllers/core`](../../core/README.md)
uses:

| Marker | Meaning |
|---|---|
| **built** | It exists and answers. 7 of them. |
| **deferred** | Planned, not started, and not next. |
| **optional** | A convenience nobody is waiting on. |
| **not being built** | Decided against, struck through, and the reason is in its own section. |

## 1. The schemes — writes · [Build order ↓](#build-order)

| # | Method and endpoint | What this API is for | Collections it touches |
|---|---|---|---|
| <a id="t1"></a>#1 — **built** | [`POST /`](#e1) | Create a rulebook and its bands in one write. The only endpoint that creates a scheme from nothing; #2 creates one from another. | [`grading_schemes`](../../../models/academics/grading/GradingScheme.java) |
| <a id="t2"></a>#2 | [`POST /{id}/versions`](#e2) | The next version of the same rulebook — "A1 moves to 90". **This is what an edit is**, because editing in place rewrites every report card ever issued. | [`grading_schemes`](../../../models/academics/grading/GradingScheme.java) |
| <a id="t3"></a>#3 — **built** | [`PATCH /{id}`](#e3) | Change **any field** of a scheme nothing has used — fixing a typo during setup. Refused the moment anything references it, except `active`; then it is #2. **Widened from `PUT /{id}/bands` on 2026-09-14.** | [`grading_schemes`](../../../models/academics/grading/GradingScheme.java), [`school_classes`](../../../models/academics/structure/SchoolClass.java) |
| <a id="t4"></a>#4 — **built** | [`POST /{id}/deactivate`](#e4) | Retire a version so it stops being offered for new work, while old report cards still resolve through it. Idempotent, and allowed on a referenced scheme — which is the state it is *for*. | [`grading_schemes`](../../../models/academics/grading/GradingScheme.java) |
| <a id="t5"></a>#5 — **built** | [`POST /{id}/reactivate`](#e5) | Put it back. The pair exists because there is no `DELETE`. Idempotent. | [`grading_schemes`](../../../models/academics/grading/GradingScheme.java) |

## 2. The schemes — reads · [Build order ↓](#build-order)

| # | Method and endpoint | What this API is for | Collections it touches |
|---|---|---|---|
| <a id="t6"></a>#6 — **built** | [`GET /`](#e6) | The school's schemes, filtered by `?active=`, `?scaleType=`, `?search=`, sorted and paged. The dropdown behind every "how is this graded" field. | [`grading_schemes`](../../../models/academics/grading/GradingScheme.java) |
| <a id="t7"></a>#7 — **built** | [`GET /{id}`](#e7) | One scheme with every band, in order. What a school reads to check its own boundaries. | [`grading_schemes`](../../../models/academics/grading/GradingScheme.java) |
| <a id="t8"></a>#8 — **built** | [`GET /{id}/resolve?value=`](#e8) | **Turn a mark into a grade.** The whole purpose of the model, and the only endpoint that proves the bands were entered correctly. | [`grading_schemes`](../../../models/academics/grading/GradingScheme.java) |
| <a id="t9"></a>#9 | [`GET /{id}/versions`](#e9) | Every version of one rulebook, oldest first. Answers "what did A1 mean in 2026?" without knowing the id of the old one. | [`grading_schemes`](../../../models/academics/grading/GradingScheme.java) |

---

<a id="build-order"></a>
# Build order

Ordered by **what it unblocks**, not by number.

| Phase | What it gives you | Endpoints | |
|---|---|---|---|
| **1** | A rulebook exists, can be read, and demonstrably converts a mark | ~~1~~, ~~6~~, ~~7~~, ~~8~~ — **complete** | built |
| **2** | Setup mistakes are fixable, and history is protected properly | ~~3~~, 2, 9 | part |
| **3** | Versions can be retired without being deleted | ~~4~~, ~~5~~ | built |

**Phase 1 is the whole of the first cut**, and #8 is in it on purpose. Without it, #1's band rules
are enforced on write and never exercised on read — the fastest way to ship a validator that is
subtly wrong and not find out. #8 is a pure function over data #1 just stored, so it costs almost
nothing and turns every band rule into something a person can see working.

**Phase 1 closed 2026-09-16 with #8**, and the argument held: the resolver is the only place in
the module where being subtly wrong is both easy and invisible, and eight mutations of it — an
exclusive bound, a skipped scale check, a gap answering 409 instead of 404 — were each caught by a
different assertion. `GradingHelper.resolveBand` sits beside the validators it protects, against
the usual "single-use logic stays inline" rule, precisely so `GradingHelperTest` can reach it.

**Phase 2 is what is left**: [#2](#e2) and [#9](#e9). They matter more now than they read: with
[#3](#e3) refusing any scheme something references, and #2 not built, **a rulebook in use cannot
have its rules changed by any route in the product** — and #3's own refusal message tells the
caller to "create the next version instead (#2)", which is a 404 today.

**#3 before #2.** Editing an unused scheme is what a school does the same afternoon it made a
typo; creating a version is what it does a year later. Building the simpler write first means #2
can be written knowing what a valid band set looks like — and in the event #3 moved every
validator onto the *stored* band shape, which is exactly what #2 needs to check a set it is
copying rather than receiving.

**#9 with #2**, because a version list is meaningless until there is more than one version.

**Nothing else in the project is blocked on any of this.** `Exam` and `ReportCard` would consume a
scheme and neither has an endpoint; `ClassSubject` already stores a `gradingSchemeDocsId` and
validates it exists, which is all it needs. This module is therefore **safe to build slowly** and
is not on anyone's critical path.

---

# Things this module deliberately will not have

- **No `DELETE`.** Three places store `gradingSchemeDocsId` and none of those references is a
  foreign key. A deleted scheme leaves every one of them pointing at nothing, and *nothing would
  fail* — a report card would simply reprint with no grades and nobody would know why. Retirement
  is #4, the same decision `controllers/academics/structure` made for classes, terms, sections and
  subjects.
- ~~**No rename, and no `PATCH` of any kind.**~~ **Reversed 2026-09-14 — see [#3](#e3).** The
  argument was that every field is either the key, a reinterpretation of every band, the history,
  or an event with its own endpoint. That was right about a scheme something has *used* and wrong
  about one nothing has: a school that mistypes a boundary during setup should not have to publish
  version 2 to fix version 1.

  **The rule moved from the field to the state.** Nothing references the scheme and every field is
  editable; something does and only `active` is. What the original bullet actually protected — a
  printed report card whose grade must not change under it — is protected exactly as well by the
  reference check, and without making a typo permanent.
- **No cross-scheme resolve.** "Grade this mark for this subject" has to walk
  `ClassSubject.gradingSchemeDocsId` → `Exam.gradingSchemeDocsId` → none, and two of those three
  live in a module with no endpoints. #8 resolves against **one named scheme** and leaves the
  chain to the caller that owns it. See [open item 6](#7-the-fallback-chain-has-no-owner).
- **No band-level endpoints.** No `POST /{id}/bands/{gradeCode}`. A band set is only ever valid as
  a whole — adding one band always risks an overlap or a gap with its neighbours — so it is
  written as a set, by #1 and #3, or not at all. Same reasoning that gave the academic year a
  whole-calendar `PUT`.
- **No `DESCRIPTOR` resolution by value.** #8 answers `404` for a descriptor scheme rather than
  guessing. A descriptor grade is *chosen*, not computed; see
  [open item 2](#2-descriptor-could-not-be-stored--settled-2026-09-13).
- **No positional — "relative" — grading, and this is the deliberate one.** CBSE's *board* result
  is not computed from fixed ranges at all: passing candidates are rank-ordered and split into
  eight equal groups, so the top 1/8th get A1 whatever they scored. If a paper is hard the A1
  boundary drops with it, and 88 marks can be an A1. The 91–100 table every example here uses is a
  **proxy scale** for school-level reporting.

  **A `GradeBand` is a fixed range, so this is structurally unrepresentable**, and that is the
  right answer rather than a gap to close. Positional grading needs the whole **cohort** before it
  can grade anybody: a rank order across every candidate in the subject, a count of who passed, and
  a rule for ties. None of that is a property of a scheme — it is a calculation over a result set,
  which is `examination`'s to own if it is ever wanted, and CBSE does it centrally so no school
  computes it. A scheme could at most record which *proxy* scale a school reports against, which is
  what it already does.

---

# To settle before building

## 1. `schemeCode` did not exist — settled 2026-09-13

[`GradingScheme`](../../../models/academics/grading/GradingScheme.java) declared:

```java
@CompoundIndex(
        name = "school_grading_code_version_uniq",
        def = "{'schoolId': 1, 'schemeCode': 1, 'schemeVersion': 1}",
        unique = true)
```

`schemeCode` appeared **exactly once in the entire project** — in that string. No field declared
it, no service wrote it, nothing read it.

MongoDB does not error on an index over a missing field; it indexes the field as `null`. So the
index was effectively `{schoolId, null, schemeVersion}`: **one scheme per school per version
string.** A school creating "CBSE Percentage" `v2026.1` and then "IB Points" `v2026.1` would have
had the second refused as a duplicate, with an error naming a field it had never heard of.

**It is the same bug `SchoolClass` carried**, settled by [open item 1 of the structure
plan](../structure/README.md#1-classcode-did-not-exist--settled-2026-09-10) — where the index
named a `classCode` no model declared and allowed one class per school per year. Twice is a
pattern, and the lesson is the same: *an index is code, and an index naming a field that does not
exist is a silent constraint on something else entirely.*

**Settled: the index is `school_grading_name_version_uniq` on `{schoolId, name, schemeVersion}`.**
No code field is introduced. The decision went the other way from the class one — a class got no
code at all and is keyed on `name`; a scheme is keyed on `name` *plus* a version, because the
whole point of a scheme is that the same rulebook exists more than once.

## 2. `DESCRIPTOR` could not be stored — settled 2026-09-13

[`GradingScaleType`](../../../models/academics/grading/enums/GradingScaleType.java) offers three scales,
and one of them had no valid representation:

```java
// GradeBand, before
@NotNull private BigDecimal minimumValue;
@NotNull private BigDecimal maximumValue;
```

A `PERCENTAGE` or `MARKS` band resolves a mark by range, so both bounds are essential. A
`DESCRIPTOR` band — "Beginning", "Developing", "Secure" — has no mark to compare: a teacher picks
it directly. Storing one meant inventing `0..1`, `1..2`, `2..3` for fields nothing would ever read.

**Settled: both bounds are nullable on the model, and required by the service.** Bean validation
cannot express *"required unless a sibling field says otherwise"*, so the rule lives in
`GradingHelper`, which can see `scaleType`:

| `scaleType` | `maximumValue` on the scheme | bounds on each band | how #8 resolves |
|---|---|---|---|
| `PERCENTAGE` | **required** — 100 | **required**, ordered, no overlaps | by range |
| `MARKS` | **required** — the paper total: 50, 25, 80 | **required**, ordered, no overlaps | by range |
| `DESCRIPTOR` | **refused** — nothing to measure | **refused** | not at all — `404` |

**An IB scheme is `PERCENTAGE` or `MARKS`, never a "1–7 scale".** The 1–7 is the grade IB
*awards*: the codes are `"7"` down to `"1"`, the bounds are raw-score boundaries, and `gradePoint`
carries the 1–7 for aggregation. An earlier fixture in this file had it backwards — `maximumValue:
7` with bands from 6.5 to 7 — which would have graded nothing correctly. IB also sets its
boundaries **per subject per session** after the papers are marked, so a 7 is roughly 75–85% and a
raw 72% can be a 7 one session and a 6 the next; that is a new `schemeVersion` each session, which
is exactly what versioning is for.

**`POINT` was renamed to `MARKS` on 2026-09-14.** It read as a *grade point*, and a grade point is
an output: a scheme keyed on one would be mapping grade points onto grade points. The scale names
what a teacher **enters**; `gradeCode` is what is awarded and `gradePoint` is what that award is
worth in an aggregate. `MARKS` matches the vocabulary `StudentMark` and `ReportCardSubjectResult`
already use — `obtainedMarks`, `maximumMarks`, `graceMarks`.

**`PERCENTAGE` and `MARKS` walk identically** and are separate because the *reported* figure
differs. A card showing "43 / 50" is not a card showing "86%", which is why
`ReportCardSubjectResult` carries `maximumMarks` and `percentage` as two fields.

The alternative was deleting the enum constant. It was kept because the model README names all
three deliberately and a scale a school picks from a list is easier to add than to re-derive.

## 3. What real boards actually do — checked 2026-09-14

The bands, the pass marks and the grade points in this file were verified against the published
scales rather than written from memory. Three things came out of it.

**The CBSE scale used throughout this file is correct for what this module does.** A1 = 91–100 at
10 points, A2 = 81–90 at 9, down to D = 33–40 at 4, with E below 33 failing — and 33% is CBSE's
pass mark. That is the scale schools use on internal and term report cards, which is the only
grading this product performs.

**ICSE fits without changes.** Grades 1–9 with **1 highest**, on fixed percentage ranges — a band
coded `"1"` covering 90–100 and so on. Nothing in the model assumes a direction, so an inverted
scale needs no special case. ICSE's subject pass is **35%**, not 33, which is exactly why `passed`
is stored per band rather than derived from a constant.

**ICSE's *aggregate* pass — 33% overall, beside the 35% per subject — is not expressible here**,
and should not be. A scheme grades one value; "did this student pass the year" reads every subject
at once. That belongs to the report card, and whoever builds `examination` needs to know it is not
already handled.

## 4. `name` is a key, so there can be no rename

Settling item 1 by indexing `name` has a consequence worth stating plainly rather than discovering
later: **`name` stopped being a label and became half the identity.**

| | addressed by | keyed by | renameable |
|---|---|---|---|
| a class | id | `name` | **yes** — #13 does it |
| a term | id | `name` | **yes** — #3 (no code since 2026-10-16) |
| a grading scheme | id | `name` + `schemeVersion` | **no endpoint exists** |

Renaming `CBSE Percentage Grading v2026.1` to `CBSE Grading v2026.1` would leave it looking
unrelated to `CBSE Percentage Grading v2027.1` — the two stop being versions of one rulebook,
which is the only thing `schemeVersion` is for. #9 would return one row where it should return
two.

**Unsettled: whether this is permanent.** The alternative is the `schemeCode` field the index
originally implied — stable, uppercase, `CBSE_PCT` — with `name` freed to be edited. Terms had
such a code until 2026-10-16 and dropped it, because nothing joined on it.
**It was not taken here**, on the grounds that a scheme has far fewer consumers than a term and a
fourth field earns its place less easily. Revisit if a school asks to rename one.

## 5. "Has this scheme been used?" is a query across three collections

#3 refuses to replace bands on a scheme anything references. Finding out whether anything does
means asking:

| Collection | Field | Endpoint that writes it |
|---|---|---|
| `school_classes.subjects[]` | `gradingSchemeDocsId` | **built** — #22 and #24 of the structure module |
| `exams` | `gradingSchemeDocsId` | none |
| `report_cards` | `gradingSchemeDocsId` | none |

**Only the first is reachable today**, and `ClassSubject` is an embedded row, so the query is
`school_classes` with `subjects.gradingSchemeDocsId` — an unindexed nested field.

**The same shape as the term-deletion problem**, which the structure module answered by never
deleting. The answers available:

- **a)** Check only what is reachable — `school_classes` today, the other two as they arrive.
  Honest, incomplete, and gets quietly less wrong over time. **Needs an index** on
  `subjects.gradingSchemeDocsId` or it is a collection scan per call.
- **b)** Refuse #3 outright once a scheme is older than its creation request — no reference check
  at all, versioning is the only path. Simplest and most conservative; makes fixing a setup typo
  needlessly painful.
- **c)** Carry a `usageCount` on the scheme, incremented by whatever references it. Fast to read
  and wrong the first time any writer forgets to increment.

**Recommendation: (a)**, with the index, and the refusal message naming which collections were
actually checked so nobody reads a pass as a guarantee. **Decide before #3**, not before #1 —
phase 1 does not touch this.

## 6. A gap between bands is not always a mistake — settled 2026-09-13

The model README says services must reject *"gaps that are not intentional"*, which is not
something a service can tell apart. `81..89` beside `91..100` leaves `90` unresolvable and is
almost certainly a typo; a scheme that grades `0..32` as `E` and says nothing above `90` because no
paper is marked that high is perfectly deliberate. Both are typeable.

**Settled: report, never refuse** — the same answer the term-weight sum arrived at in
[open item 3 of the structure plan](../structure/README.md#3-term-weights-cannot-be-validated-one-patch-at-a-time--settled-2026-09-12).
#1 and #3 return a `warning` naming the uncovered ranges; #8 answers `404 GRADE_NOT_RESOLVABLE`
for a value that lands in one, which is where a real gap actually hurts and where the message can
be specific about it.

**Overlaps are refused, and that asymmetry is the point.** A gap means one mark has *no* grade,
which is visible and fixable. An overlap means one mark has *two*, and which one wins depends on
the order the bands happen to be stored in — silently, differently, per scheme.

### The half building #1 did not see coming: a scale cannot be tiled

**Bounds are inclusive at both ends, so adjacent bands always leave a sliver.** `81..90` beside
`91..100` does not cover `90.5`. Closing it by writing `81..90` and `90..100` is an *overlap*,
which is refused. **There is no third option** — every percentage scheme ever written has slivers,
including the CBSE one every example in this file is drawn from.

A first implementation reported them, and a unit test written to prove a clean scheme was silent
failed instead: the most standard grading scale in the country produced a warning about `90 to 91`.
A warning that fires on almost every valid scheme is one nobody reads.

**So a gap is measured in whole marks.** It is reported only when an integer can land in it:

| bands | gap | reported? |
|---|---|---|
| `81..90`, `91..100` | `90 → 91` | **no** — no whole mark fits |
| `0..32`, `81..90` | `32 → 81` | **yes** — 33 through 80 |
| `0..50.4`, `50.6..100` | `50.4 → 50.6` | **no** |
| `0..99` on a scale of 100 | `99 → 100` | **yes** — 100 itself is ungraded |
| `1..100` | `0 → 1` | **yes** — 0 itself is ungraded |

**The three edges are not the same question**, which those last two rows are the reason for. The
scale is `[0, maximumValue]` with both ends gradeable, so a *leading* gap is closed at 0, a
*middle* gap is open at both ends (each band claims its own boundary), and a *trailing* gap is
closed at the ceiling. Treating all three alike would either invent a gap at 0 on every scheme or
miss an ungraded ceiling on the schemes that have one.

**The cost is fractional marks, and it is accepted.** A school awarding `90.5` gets no warning
that `90.5` has no grade. #8 still answers `404` for it, which is where it is discoverable and
where the message can name the two bands it fell between.

## 7. The fallback chain has no owner

Three fields resolve a subject's grading scheme, in order:

```text
ClassSubject.gradingSchemeDocsId    this subject grades differently
      ↓ if null
Exam.gradingSchemeDocsId            the exam's default
      ↓ if null
none                                raw marks, no letter grade
```

The first is built. The second lives on [`Exam`](../../../models/academics/examination/Exam.java),
which has no endpoints, and the chain has **no single place that walks it** — the `examination`
module's README describes the order in prose and no code implements it.

**This module deliberately does not implement it either.** #8 resolves against one scheme the
caller names. Whoever builds mark entry owns the chain, and it should be written **once** there
rather than twice — the same conclusion [open item 7 of the structure
plan](../structure/README.md#7-academictermresultslocked-and-academicyearresultslocked-both-exist)
reached about the two `resultsLocked` flags.

---

# Where the code will live

Following the four folder rules in `memory/backend/code-writing-rules`:

```text
controllers/academics/grading/
├── README.md                            <- this file
└── GradingSchemeController.java

services/academics/grading/
├── GradingSchemeService.java            built — #1
├── helper/GradingHelper.java            built — band coherence; the resolve arithmetic joins it
└── utils/GradingSchemeServiceUtils.java one scheme by id — not needed until #7

repositories/academics/gradingscheme/
├── GradingSchemeRepository.java         built — findByIdAndSchoolId, and #1's key check
├── GradingSchemeRepositoryCustom.java   built — #6's filtered, paged search
└── GradingSchemeRepositoryImpl.java     built — beside its interface, or Spring finds nothing

dto/academics/gradingscheme/{request,response}/
```

**Its own controller, not `SchoolClassController`'s.** A scheme shares no path segment with a
class — no `{year}`, no `{classId}` — and the only thing connecting them is a stored id.

**A helper of its own, not `AcademicsHelper`.** That class is explicitly *"the rules MongoDB
cannot express about terms"* and its methods all take a term list. Band coherence shares nothing
with it but a module name. The two conventions it must follow are the ones already written there:
no check calls another check, and every method takes the band set rather than reading it.

**One warning, repeated from the plans module:** Spring Data resolves a custom fragment
`XRepositoryImpl` by **name and package**. Put it beside its interface, or the app compiles,
starts, and fails only when somebody calls `search`.

---

# Appendix — what each field can hold

## `grading_schemes` — [GradingScheme](../../../models/academics/grading/GradingScheme.java)

| Field | Type | What can be in it |
|---|---|---|
| `name` | String, required | The rulebook's name — `"CBSE Percentage Grading"`. **Unique with `schoolId + schemeVersion`**, so it is a key rather than a label: there is no rename. Versions of one rulebook must carry the identical name or #9 stops finding them. |
| `schemeVersion` | String, required | `"2026.1"`. Free text, ordered by the school's own convention. **Never changes on a saved scheme** — moving a boundary means a new document, not a new value here. |
| `scaleType` | Enum, required | `PERCENTAGE` · `MARKS` · `DESCRIPTOR`. **Names what a teacher enters, never what comes out** — `gradeCode` is the award and `gradePoint` its weight, both mapped *from* a value on one of these. Decides whether bands carry bounds at all, and whether #8 can answer. **Never changes**: it reinterprets every band under it. |
| `maximumValue` | BigDecimal, `DECIMAL128` | The ceiling bands are read against: `100` for a percentage, the paper total for marks. **Required for `PERCENTAGE` and `MARKS`, refused for `DESCRIPTOR`.** |
| `gradeBands` | List, required non-empty | Ordered, non-overlapping, inside `maximumValue`, `gradeCode` unique within the set. Written whole by #1 and #3; never one at a time. |
| `active` | Boolean, required | `true` at create; `false` from #4, `true` from #5. **Not the record lifecycle** — an inactive scheme is still resolved by every report card that used it; it just stops appearing in dropdowns. |

## `grading_schemes.gradeBands[]` — [GradeBand](../../../models/academics/grading/embedded/GradeBand.java)

| Field | Type | What can be in it |
|---|---|---|
| `gradeCode` | String, required | What prints on the card — `"A1"`, `"7"`, `"DEVELOPING"`. Unique within the scheme, case-insensitively. |
| `minimumValue` | BigDecimal, `DECIMAL128` | Inclusive lower bound. **Required for `PERCENTAGE`/`MARKS`, refused for `DESCRIPTOR`.** |
| `maximumValue` | BigDecimal, `DECIMAL128` | Inclusive upper bound — a band ending `90` includes `90`. Same rule as above, and must be `>= minimumValue`. |
| `gradePoint` | BigDecimal, `DECIMAL128`, optional | What this band contributes to a CGPA. **An output, never an input** — no `scaleType` resolves a band *by* it; it is what the band is worth once found. An IB scheme carries 7 here on the band coded `"7"` and resolves that band from a raw score. Null means the scheme grades without points, which is normal — not a missing value. |
| `description` | String, optional | `"Outstanding"`. What a parent reads beside the code. |
| `passed` | Boolean, required | Whether this band is a pass. **Stored, not derived from a threshold**: a practical may pass at 40 where theory passes at 33, and some boards have no pass/fail at all. |

## The refusal codes this module introduces

| Code | Status | When |
|---|---|---|
| `GRADING_SCHEME_NOT_FOUND` | 404 | no scheme with that id in this school |
| `GRADE_NOT_RESOLVABLE` | 404 | #8 — the value is inside the scale but lands in a gap between bands |
| `SCHEME_VERSION_TAKEN` | 409 | this school already has that `name` + `schemeVersion` |
| `GRADE_BANDS_REQUIRED` | 400 | an empty band list — a scheme that grades nothing is not a scheme |
| `GRADE_BAND_CODE_TAKEN` | 409 | two bands in one set share a `gradeCode` |
| `GRADE_BAND_BOUNDS_REQUIRED` | 400 | a `PERCENTAGE`/`MARKS` band with no bounds |
| `GRADE_BAND_BOUNDS_NOT_ALLOWED` | 400 | a `DESCRIPTOR` band carrying bounds, or a `DESCRIPTOR` scheme carrying `maximumValue` |
| `SCALE_MAXIMUM_REQUIRED` | 400 | a `PERCENTAGE`/`MARKS` scheme with no `maximumValue`, or one that is zero or below — a scale nothing can be measured against |
| `INVALID_GRADE_BAND_RANGE` | 400 | `maximumValue` below `minimumValue` on one band |
| `GRADE_BANDS_OVERLAP` | 409 | two bands cover the same value — refused, unlike a gap |
| `GRADE_BAND_OUTSIDE_SCALE` | 409 | a band reaches past the scheme's `maximumValue`, or below zero |
| `VALUE_OUTSIDE_SCALE` | 400 | #8 — the value asked about is above `maximumValue` or below zero |
| `SCHEME_NOT_RESOLVABLE_BY_VALUE` | 409 | #8 against a `DESCRIPTOR` scheme — a descriptor grade is chosen, not computed |
| `SCHEME_STILL_REFERENCED` | 409 | #3 — something already uses this scheme, so its rules are history now; use #2. Retiring it is still allowed, through #4 |
| `SCHEME_KEY_REQUIRED` | 400 | #3 — `"name": ""` or `"schemeVersion": ""`; the key can be replaced, never removed |
| `INVALID_SORT_FIELD` | 400 | #6 — a `?sort=` field outside the allowlist. Reuses the shared code; the message lists what is allowed |
| `NOTHING_TO_UPDATE` | 400 | reuses core's code |

---

<a id="what-every-api-touches-field-by-field"></a>
# Appendix — what every API touches, field by field

## The schemes — writes · 1–5

<a id="e1"></a>
**[#1](#t1) · `POST /`** — built

- [`grading_schemes`](../../../models/academics/grading/GradingScheme.java) — *reads*: whether this school already has that `name` + `schemeVersion`
- [`grading_schemes`](../../../models/academics/grading/GradingScheme.java) — *insert*: `schoolId`, `name`, `schemeVersion`, `scaleType`, `maximumValue`, `gradeBands`, `active` = `true`

### Request and response

<table>
<tr><th align="left">Request body</th><th align="left">Response body</th></tr>
<tr valign="top">
<td><pre>
POST /schools/current/grading-schemes

{
  "name": "CBSE Percentage Grading", // REQUIRED, max 120
  "schemeVersion": "2026.1",         // REQUIRED, max 40
  "scaleType": "PERCENTAGE",         // REQUIRED: PERCENTAGE,
                                     // MARKS or DESCRIPTOR
  "maximumValue": 100,               // REQUIRED for PERCENTAGE
                                     // and MARKS; refused for
                                     // DESCRIPTOR
  "gradeBands": [                    // REQUIRED, 1 to 40
    {
      "gradeCode": "A1",             // REQUIRED, max 40
      "minimumValue": 91,            // same rule as the
      "maximumValue": 100,           // scheme's maximumValue
      "gradePoint": 10,              // optional, 0 or more
      "description": "Outstanding",  // optional, max 200
      "passed": true                 // optional, default true
    }
  ]
}
</pre></td>
<td><pre>
201 Created — GradingSchemeResponse
Location: /schools/current/grading-schemes/{id}

{
  "gradingSchemeDocsId": "6aa1f0c2e3b04ec5e8830201",
  "name": "CBSE Percentage Grading",
  "schemeVersion": "2026.1",
  "scaleType": "PERCENTAGE",
  "maximumValue": 100,
  "bandCount": 2,
  "gradeBands": [
    {
      "gradeCode": "A1",
      "minimumValue": 91,
      "maximumValue": 100,
      "gradePoint": 10,
      "description": "Outstanding",
      "passed": true
    },
    {
      "gradeCode": "E",
      "minimumValue": 0,
      "maximumValue": 32,
      "gradePoint": 0,
      "description": "Needs Improvement",
      "passed": false
    }
  ],
  "active": true,
  "warning": "Part of this scale has no grade:
    32 to 91. ...",      // only when part of the
                         // scale has no grade
  "nextStep": "Reference this scheme by
    gradingSchemeDocsId — ..."
}
</pre></td>
</tr>
</table>

**Every field on the request**

| Field | Required | What it accepts, and what its absence means |
|---|---|---|
| `name` | **yes** | Max 120, `@NotBlank`. Half the unique key with `schemeVersion`, compared ignoring case. |
| `schemeVersion` | **yes** | Max 40, `@NotBlank`. Free text — `"2026.1"`. |
| `scaleType` | **yes** | `PERCENTAGE`, `MARKS` or `DESCRIPTOR`, in either case. Anything else is a `400` naming the three. |
| `maximumValue` | **for `PERCENTAGE`/`MARKS`** | The ceiling bands are read against. Refused for `DESCRIPTOR`. |
| `gradeBands` | **yes** | 1 to 40 bands, stored in the order given. |
| `gradeBands[].gradeCode` | **yes** | Max 40. What prints on the card. Unique within the set. |
| `gradeBands[].minimumValue` | **for `PERCENTAGE`/`MARKS`** | Inclusive lower bound. Refused on a `DESCRIPTOR` scale. |
| `gradeBands[].maximumValue` | **for `PERCENTAGE`/`MARKS`** | Inclusive upper bound, `>= minimumValue`. Refused on a `DESCRIPTOR` scale. |
| `gradeBands[].gradePoint` | no | `0` or more (`@DecimalMin("0")`). Absent means the scheme grades without points. |
| `gradeBands[].description` | no | Max 200. What a parent reads beside the code. |
| `gradeBands[].passed` | no | Absent means `true`. |

**Refusals**

| Status | Code | When |
|---|---|---|
| 400 | `VALIDATION_FAILED` | a required field is missing, a limit is passed, a `gradePoint` is negative, or there are no bands or more than 40 |
| 400 | `INVALID_VALUE` | `scaleType` is not one of the three |
| 400 | `TENANT_NOT_RESOLVED` | no school is signed in for this request |
| 404 | `SCHOOL_NOT_FOUND` | the signed-in school does not exist |
| 409 | `SCHOOL_NOT_ACTIVE` | gate 1 — the school is not live |
| 404 | `SUBSCRIPTION_NOT_FOUND` | gate 2 — the school has no subscription |
| 409 | `SUBSCRIPTION_NOT_USABLE` | gate 2 — the school's subscription does not allow work |
| 400 | `SCALE_MAXIMUM_REQUIRED` | a `PERCENTAGE`/`MARKS` scheme with no `maximumValue`, or one that is zero or below |
| 400 | `GRADE_BAND_BOUNDS_REQUIRED` | a `PERCENTAGE`/`MARKS` band with no bounds |
| 400 | `GRADE_BAND_BOUNDS_NOT_ALLOWED` | a `DESCRIPTOR` band carrying bounds, or a `DESCRIPTOR` scheme carrying `maximumValue` |
| 400 | `INVALID_GRADE_BAND_RANGE` | `maximumValue` below `minimumValue` on one band |
| 409 | `GRADE_BAND_CODE_TAKEN` | two bands in one set share a `gradeCode` |
| 409 | `GRADE_BAND_OUTSIDE_SCALE` | a band reaches past the scheme's `maximumValue`, or below zero |
| 409 | `GRADE_BANDS_OVERLAP` | two bands cover the same value |
| 409 | `SCHEME_VERSION_TAKEN` | this school already has that `name` + `schemeVersion`, ignoring case |

- **The scale decides the shape of everything under it**, and is checked first: `DESCRIPTOR` refuses `maximumValue` and refuses bounds on every band; `PERCENTAGE` and `MARKS` require all three. Checking a band's bounds before knowing the scale would produce the right refusal for the wrong reason.
- **Then the band set, as a set**, in this order: each band's own range is not inverted (`400 INVALID_GRADE_BAND_RANGE`), no code repeats (`409 GRADE_BAND_CODE_TAKEN`), none reaches outside the scale (`409 GRADE_BAND_OUTSIDE_SCALE`), none overlaps another (`409 GRADE_BANDS_OVERLAP`). Order matters for the same reason it does in the term plan: an inverted range checked last gets reported as an overlap, which is true and says the wrong thing.
- **Gaps are reported, not refused** — a `warning` naming the uncovered ranges, and **measured in whole marks**: `90 → 91` holds no integer and is silent, `32 → 81` holds 33 through 80 and is not. Inclusive bounds mean adjacent bands always leave a sliver, so reporting every one would warn on almost every valid scheme. See [open item 6](#6-a-gap-between-bands-is-not-always-a-mistake--settled-2026-09-13).
- **`active` is not accepted at create.** It is an event with its own endpoints, #4 and #5, and a scheme created already retired is a state nothing asked for. Same rule as every other create in `academics`.
- **Bands are stored in the order given, not re-sorted.** A school listing `A1` first means A1 first, and a response that silently reordered them would make a typo hard to spot against the paper it was copied from. The *checks* sort a copy, because overlap is a question about the set rather than about the list.
- **`passed` defaults to `true` when omitted**, matching the model. An author listing eight bands should have to say which ones fail, not repeat `"passed": true` seven times.
- **The key check runs last, after the bands.** A caller who sent a broken scale should hear about the scale — being told the name is taken, fixing that, and only then hearing about the bands is two round trips for one broken request.
- **Covered by [`GradingHelperTest`](../../../../../../../../test/java/com/orbitastra/backend/services/academics/grading/helper/GradingHelperTest.java)** — 23 cases over the band rules, written because a set that *validates* but resolves wrongly is the failure mode a create-only module cannot see. It is what caught the tiling problem in open item 5.

<a id="e2"></a>
**[#2](#t2) · `POST /{id}/versions`** — planned

- [`grading_schemes`](../../../models/academics/grading/GradingScheme.java) — *reads*: the source scheme, for `name` and `scaleType`
- [`grading_schemes`](../../../models/academics/grading/GradingScheme.java) — *insert*: a new document — `name` and `scaleType` **copied**, `schemeVersion` and `gradeBands` from the body, `active` = `true`

### Request and response

<table>
<tr><th align="left">Request body</th><th align="left">Response body</th></tr>
<tr valign="top">
<td><pre>
POST /schools/current/grading-schemes
     /{id}/versions

{
  "schemeVersion": "2027.1",  // REQUIRED
  "maximumValue": 100,        // may change; every band
                              // is re-checked against it
  "gradeBands": [ ... ]       // REQUIRED, the shape #1 takes
}

// name and scaleType are copied from
// the source scheme, never accepted.
</pre></td>
<td><pre>
201 Created — planned: a new scheme,
in the shape #1 returns
</pre></td>
</tr>
</table>

**Every field on the request**

| Field | Required | What it accepts, and what its absence means |
|---|---|---|
| `id` (path) | **yes** | The source scheme. It is not modified, and not deactivated. |
| `schemeVersion` | **yes** | The new version. Must be free for this `name`. |
| `maximumValue` | no | May change — the same rulebook rescaled. Every band is re-checked against the new ceiling. |
| `gradeBands` | **yes** | The new band set, under the same rules as #1. |

**Refusals**

| Status | Code | When |
|---|---|---|
| 400 | `TENANT_NOT_RESOLVED` | no school is signed in for this request |
| 404 | `SCHOOL_NOT_FOUND` | the signed-in school does not exist |
| 409 | `SCHOOL_NOT_ACTIVE` | gate 1 — the school is not live |
| 404 | `SUBSCRIPTION_NOT_FOUND` | gate 2 — the school has no subscription |
| 409 | `SUBSCRIPTION_NOT_USABLE` | gate 2 — the school's subscription does not allow work |
| 404 | `GRADING_SCHEME_NOT_FOUND` | no scheme with that id in this school — a malformed id included |
| 400 / 409 | the band codes [#1](#e1) lists | the new band set breaks a band rule |
| 409 | `SCHEME_VERSION_TAKEN` | that `name` already has that version |

- **`name` is copied, never accepted.** It is what makes the new document a version *of this one*; taking it from the body would let a caller create an unrelated scheme through an endpoint whose whole purpose is relatedness.
- **`scaleType` is copied too.** A "version" that changed a percentage scale into a point scale is a different rulebook wearing the same name, and #9 would list the two as though a student could be compared across them.
- **`maximumValue` may change**, and that is the interesting exception: a school moving from marks out of 100 to marks out of 50 is the same rulebook rescaled. Every band is re-checked against the new ceiling.
- **The source is not modified**, including not being deactivated. Retiring the old version is #4, a separate decision a school may not want yet — both versions being active at once is normal while a year is in flight.
- **`409 SCHEME_VERSION_TAKEN`** if that `name` already has that version.

<a id="e3"></a>
**[#3](#t3) · `PATCH /{id}`** — built

- [`grading_schemes`](../../../models/academics/grading/GradingScheme.java) — *reads*: the scheme, by id, scoped to the school
- [`school_classes`](../../../models/academics/structure/SchoolClass.java) — *reads*: whether any `subjects[].gradingSchemeDocsId` is this scheme — **only when the body touches grading**
- [`grading_schemes`](../../../models/academics/grading/GradingScheme.java) — *reads*: the key, when `name` or `schemeVersion` moved
- [`grading_schemes`](../../../models/academics/grading/GradingScheme.java) — *updates*: `name`, `schemeVersion`, `scaleType`, `maximumValue`, `gradeBands`, `active`

### Request and response

<table>
<tr><th align="left">Request body</th><th align="left">Response body</th></tr>
<tr valign="top">
<td><pre>
PATCH /schools/current/grading-schemes/{id}

{
  "name": "CBSE Percentage Grading", // optional, max 120
  "schemeVersion": "2026.2",         // optional, max 40
  "scaleType": "PERCENTAGE",         // optional
  "maximumValue": 100,               // optional
  "gradeBands": [ ... ]              // optional, 1 to 40,
                                     // the shape #1 takes;
                                     // replaces the whole set
}

// All optional, but a body with none
// of them is a 400.
</pre></td>
<td><pre>
200 OK — GradingSchemeResponse

{
  "gradingSchemeDocsId": "6aa1f0c2e3b04ec5e8830201",
  "name": "CBSE Percentage Grading",
  "schemeVersion": "2026.1",
  "scaleType": "PERCENTAGE",
  "maximumValue": 100,
  "bandCount": 2,
  "gradeBands": [
    {
      "gradeCode": "A1",
      "minimumValue": 91,
      "maximumValue": 100,
      "gradePoint": 10,
      "description": "Outstanding",
      "passed": true
    },
    {
      "gradeCode": "E",
      "minimumValue": 0,
      "maximumValue": 32,
      "gradePoint": 0,
      "description": "Needs Improvement",
      "passed": false
    }
  ],
  "active": true,
  "warning": "Part of this scale has no grade:
    32 to 91. ...",      // only when part of the
                         // scale has no grade
  "nextStep": "Editable only while nothing
    references it. ..."
}
</pre></td>
</tr>
</table>

**Every field on the request**

| Field | Required | What it accepts, and what its absence means |
|---|---|---|
| `id` (path) | **yes** | The scheme to change. |
| `name` | no | Max 120. Absent leaves it. `""` is `400 SCHEME_KEY_REQUIRED` — the key can be replaced, never removed. |
| `schemeVersion` | no | Max 40. Absent leaves it. `""` is `400 SCHEME_KEY_REQUIRED`. |
| `scaleType` | no | `PERCENTAGE`, `MARKS` or `DESCRIPTOR`. Absent leaves it. |
| `maximumValue` | no | Absent leaves it — except on a `DESCRIPTOR` scale, where it is cleared. |
| `gradeBands` | no | Absent leaves every band. Present replaces the whole set; an empty list is `400 GRADE_BANDS_REQUIRED`. |

**Refusals**

| Status | Code | When |
|---|---|---|
| 400 | `VALIDATION_FAILED` | a limit is passed, a `gradePoint` is negative, or more than 40 bands |
| 400 | `INVALID_VALUE` | `scaleType` is not one of the three |
| 400 | `NOTHING_TO_UPDATE` | the body changes nothing |
| 400 | `TENANT_NOT_RESOLVED` | no school is signed in for this request |
| 404 | `SCHOOL_NOT_FOUND` | the signed-in school does not exist |
| 409 | `SCHOOL_NOT_ACTIVE` | gate 1 — the school is not live |
| 404 | `SUBSCRIPTION_NOT_FOUND` | gate 2 — the school has no subscription |
| 409 | `SUBSCRIPTION_NOT_USABLE` | gate 2 — the school's subscription does not allow work |
| 404 | `GRADING_SCHEME_NOT_FOUND` | no scheme with that id in this school — a malformed id included |
| 409 | `SCHEME_STILL_REFERENCED` | something already uses this scheme — use #2, or retire it with #4 |
| 400 | `SCHEME_KEY_REQUIRED` | `"name": ""` or `"schemeVersion": ""` |
| 400 | `GRADE_BANDS_REQUIRED` | `gradeBands` is an empty list |
| 400 | `SCALE_MAXIMUM_REQUIRED` | a `PERCENTAGE`/`MARKS` scheme with no `maximumValue`, or one that is zero or below |
| 400 | `GRADE_BAND_BOUNDS_REQUIRED` | a `PERCENTAGE`/`MARKS` band with no bounds |
| 400 | `GRADE_BAND_BOUNDS_NOT_ALLOWED` | a `DESCRIPTOR` band carrying bounds, or a `DESCRIPTOR` scheme carrying `maximumValue` |
| 400 | `INVALID_GRADE_BAND_RANGE` | `maximumValue` below `minimumValue` on one band |
| 409 | `GRADE_BAND_CODE_TAKEN` | two bands in one set share a `gradeCode` |
| 409 | `GRADE_BAND_OUTSIDE_SCALE` | a band reaches past the scheme's `maximumValue`, or below zero |
| 409 | `GRADE_BANDS_OVERLAP` | two bands cover the same value |
| 409 | `SCHEME_VERSION_TAKEN` | the new `name` + `schemeVersion` is already another scheme's |
| 409 | `CONCURRENT_MODIFICATION` | two people changed this scheme at the same moment — retry |

**Widened from `PUT /{id}/bands` on 2026-09-14**, and with it this module's "no `PATCH` of any kind" rule was reversed. The old rule reasoned field by field — the key cannot move, the scale reinterprets every band, the bands are the history — and every one of those is true of a scheme **something has used**. None is true of one nothing has, and a school that mistypes a boundary during setup should not have to publish version 2 to fix version 1.

**So the rule moved from the field to the state:**

```text
nothing references this scheme   every field is editable
something references it          409, whatever the body says
```

- **The guard is unconditional**, because every field this endpoint carries changes what a stored grade means. `active` briefly lived here on 2026-09-14 and moved to [#4](#e4) and [#5](#e5) the same day — it is the one lifecycle flag, and every other one in this project is a POST event with a name.
- **Which means a referenced scheme has no editable field here at all**, and that is the honest shape: the only thing you may still do to it is retire it, and retiring is #4.
- **Every rule #1 applies is re-applied against the RESULTING scheme**, not the body — which is what makes a half-change safe to send. Lowering `maximumValue` is checked against the bands that were *not* sent (`409 GRADE_BAND_OUTSIDE_SCALE`); switching to `DESCRIPTOR` is checked against stored bands that still carry bounds (`400 GRADE_BAND_BOUNDS_NOT_ALLOWED`, and the fix is to send the new bands in the same request).
- **That is what moved every validator onto the stored band shape.** `gapWarning` already took it; the other five followed, because a PATCH validates the scheme it is about to *become* and the alternative was an overload of every check. #1 lost nothing — it now builds its documents first and validates what it will actually save.
- **`maximumValue` is DERIVED on a descriptor scale**, the one place absent does not mean "leave it alone". A PATCH has no way to send "remove this number", so keeping the stored ceiling would make `PERCENTAGE → DESCRIPTOR` **impossible** — every such request would `400` with nothing the caller could do. It is not a guess: there is exactly one legal value, absent. The reverse needs no rule, because `SCALE_MAXIMUM_REQUIRED` says what to send.
- **The band set is replaced whole or not at all.** Send `gradeBands` and every band changes; leave it out and none do. There is no per-band edit, because adding or moving one always risks an overlap or a gap with its neighbours and the checks that catch those read the entire set. An empty list is `400 GRADE_BANDS_REQUIRED` — clearing the bands is not a way to retire a scheme.
- **The key is re-checked only when it moved**, excluding this scheme by id — which is what lets a scheme keep the name it has while the version changes, and the reverse.
- **The reference check is incomplete and the message says so.** Only `school_classes` is reachable; `exams` and `report_cards` store the same id and have no repository, because neither has an endpoint to write a row. The refusal names what was actually checked, so a pass is never read as a guarantee. See [open item 5](#5-has-this-scheme-been-used-is-a-query-across-three-collections).
- **Nothing is written until every check has passed**, so a refusal leaves the scheme exactly as it was.

<a id="e4"></a>
**[#4](#t4) · `POST /{id}/deactivate`** — built

- [`grading_schemes`](../../../models/academics/grading/GradingScheme.java) — *updates*: `active` = `false`, and nothing else

### Request and response

<table>
<tr><th align="left">Request body</th><th align="left">Response body</th></tr>
<tr valign="top">
<td><pre>
POST /schools/current/grading-schemes
     /{id}/deactivate

// No body.
</pre></td>
<td><pre>
200 OK — GradingSchemeResponse

{
  "gradingSchemeDocsId": "6aa1f0c2e3b04ec5e8830201",
  "name": "CBSE Percentage Grading",
  "schemeVersion": "2026.1",
  "scaleType": "PERCENTAGE",
  "maximumValue": 100,
  "bandCount": 2,
  "gradeBands": [
    {
      "gradeCode": "A1",
      "minimumValue": 91,
      "maximumValue": 100,
      "gradePoint": 10,
      "description": "Outstanding",
      "passed": true
    },
    {
      "gradeCode": "E",
      "minimumValue": 0,
      "maximumValue": 32,
      "gradePoint": 0,
      "description": "Needs Improvement",
      "passed": false
    }
  ],
  "active": false,
  "warning": "Part of this scale has no grade:
    32 to 91. ...",      // only when part of the
                         // scale has no grade
  "nextStep": "'CBSE Percentage Grading' version
    2026.1 is no longer offered for new work. ..."
}
</pre></td>
</tr>
</table>

**Every field on the request**

| Field | Required | What it accepts, and what its absence means |
|---|---|---|
| `id` (path) | **yes** | The scheme. Already in that state is a `200`, not a refusal. |

**Refusals**

| Status | Code | When |
|---|---|---|
| 400 | `TENANT_NOT_RESOLVED` | no school is signed in for this request |
| 404 | `SCHOOL_NOT_FOUND` | the signed-in school does not exist |
| 409 | `SCHOOL_NOT_ACTIVE` | gate 1 — the school is not live |
| 404 | `SUBSCRIPTION_NOT_FOUND` | gate 2 — the school has no subscription |
| 409 | `SUBSCRIPTION_NOT_USABLE` | gate 2 — the school's subscription does not allow work |
| 404 | `GRADING_SCHEME_NOT_FOUND` | no scheme with that id in this school — a malformed id included |

- **No body, and no `409` in it** beyond the gates and the 404.
- **Idempotent** — already retired is a `200` saying so. A refusal would turn "make sure this is retired" into a request a caller has to read the state before daring to send.
- **It does not stop the scheme resolving.** #7 and #8 answer for a retired version and must: a report card issued in 2026 reprints through the 2026 rules long after the school moved to 2027's. `active` governs what is *offered for new work*, nothing else.
- **No reference check, deliberately** — unlike #3. Retiring a scheme everything uses is exactly what a school does when it publishes the next version, so **the one state #3 refuses outright is the state this endpoint is for.**

<a id="e5"></a>
**[#5](#t5) · `POST /{id}/reactivate`** — built

- [`grading_schemes`](../../../models/academics/grading/GradingScheme.java) — *updates*: `active` = `true`

### Request and response

<table>
<tr><th align="left">Request body</th><th align="left">Response body</th></tr>
<tr valign="top">
<td><pre>
POST /schools/current/grading-schemes
     /{id}/reactivate

// No body.
</pre></td>
<td><pre>
200 OK — GradingSchemeResponse

{
  "gradingSchemeDocsId": "6aa1f0c2e3b04ec5e8830201",
  "name": "CBSE Percentage Grading",
  "schemeVersion": "2026.1",
  "scaleType": "PERCENTAGE",
  "maximumValue": 100,
  "bandCount": 2,
  "gradeBands": [
    {
      "gradeCode": "A1",
      "minimumValue": 91,
      "maximumValue": 100,
      "gradePoint": 10,
      "description": "Outstanding",
      "passed": true
    },
    {
      "gradeCode": "E",
      "minimumValue": 0,
      "maximumValue": 32,
      "gradePoint": 0,
      "description": "Needs Improvement",
      "passed": false
    }
  ],
  "active": true,
  "warning": "Part of this scale has no grade:
    32 to 91. ...",      // only when part of the
                         // scale has no grade
  "nextStep": "'CBSE Percentage Grading' version
    2026.1 is offered for new work again. ..."
}
</pre></td>
</tr>
</table>

**Every field on the request**

| Field | Required | What it accepts, and what its absence means |
|---|---|---|
| `id` (path) | **yes** | The scheme. Already in that state is a `200`, not a refusal. |

**Refusals**

| Status | Code | When |
|---|---|---|
| 400 | `TENANT_NOT_RESOLVED` | no school is signed in for this request |
| 404 | `SCHOOL_NOT_FOUND` | the signed-in school does not exist |
| 409 | `SCHOOL_NOT_ACTIVE` | gate 1 — the school is not live |
| 404 | `SUBSCRIPTION_NOT_FOUND` | gate 2 — the school has no subscription |
| 409 | `SUBSCRIPTION_NOT_USABLE` | gate 2 — the school's subscription does not allow work |
| 404 | `GRADING_SCHEME_NOT_FOUND` | no scheme with that id in this school — a malformed id included |

- **Idempotent**, and it exists because there is no `DELETE`. A school that retired the wrong version needs a way back that is not a third version.

**Both were dropped on 2026-09-14 and restored the same day.** The argument for dropping them was that #3 could carry `active` and two mechanisms for one field is how they drift. The argument against is stronger and was missed: **every other lifecycle flag in this project is a POST event with a name** — `/results/lock` and `/results/unlock` on a term, `/enrollment/enable`, `/enrollment/disable`, `/results/lock`, `/results/unlock` on a year, eight across two modules — and `AcademicTermUpdateRequest` refuses `active` in these exact words: *"events with meanings, not fields to toggle in passing"*. A grading scheme is not the one document that should differ.

**Taking `active` back off #3 also simplified it.** Every field that record still carries changes what a stored grade means, so [#3](#e3)'s reference check is now unconditional rather than first asking whether the body touched grading at all.

## The schemes — reads · 6–9

<a id="e6"></a>
**[#6](#t6) · `GET /`** — built

- [`grading_schemes`](../../../models/academics/grading/GradingScheme.java) — *reads*: one page, filtered

### Request and response

<table>
<tr><th align="left">Request body</th><th align="left">Response body</th></tr>
<tr valign="top">
<td><pre>
GET /schools/current/grading-schemes
    ?active=true          // optional
    &scaleType=percentage // optional, any case
    &search=cbse          // optional, matches name
    &page=0               // optional, default 0
    &size=20              // optional, 1 to 100
    &sort=name,asc        // optional, allowlist
</pre></td>
<td><pre>
200 OK — PageResponse of GradingSchemeSummaryResponse

{
  "content": [
    {
      "gradingSchemeDocsId": "6aa1f0c2e3b04ec5e8830201",
      "name": "CBSE Percentage Grading",
      "schemeVersion": "2026.1",
      "scaleType": "PERCENTAGE",
      "maximumValue": 100,
      "bandCount": 9,
      "active": true
    }
  ],
  "page": 0,
  "size": 20,
  "totalElements": 1,
  "totalPages": 1,
  "hasNext": false,
  "hasPrevious": false
}
</pre></td>
</tr>
</table>

**Every field on the request**

| Field | Required | What it accepts, and what its absence means |
|---|---|---|
| `active` | no | `true` or `false`. Absent returns both. |
| `scaleType` | no | `PERCENTAGE`, `MARKS` or `DESCRIPTOR`, in either case. Absent returns every scale. |
| `search` | no | Matches `name` anywhere, ignoring case. Absent matches everything. |
| `page` | no | From 0. Absent means 0. |
| `size` | no | 1 to 100. Absent means 20. |
| `sort` | no | One of `name`, `schemeVersion`, `scaleType`, `createdAt`, `updatedAt`. Absent sorts by `name`, then `schemeVersion`. |

**Refusals**

| Status | Code | When |
|---|---|---|
| 400 | `TENANT_NOT_RESOLVED` | no school is signed in for this request |
| 404 | `SCHOOL_NOT_FOUND` | the signed-in school does not exist |
| 400 | `INVALID_PARAMETER` | `?active=` or `?scaleType=` is not a value it accepts |
| 400 | `INVALID_PAGE` | `?page=` below 0 |
| 400 | `INVALID_PAGE_SIZE` | `?size=` outside 1 to 100 |
| 400 | `INVALID_SORT_FIELD` | a `?sort=` field outside the allowlist |
| 400 | `INVALID_SORT_DIRECTION` | a `?sort=` direction other than `asc` or `desc` |

- **Three filters, all optional, all AND-ed**: `?active=` (absent returns both, which is not the same as `false`), `?scaleType=` (case-insensitive since 2026-09-16 — it refused its own lower case until then), `?search=` matching `name` case-insensitively anywhere.
- **`?search=` matches `name` only**, unlike the term list which also matches a code. There is no code to match — which is itself an argument for [open item 4](#4-name-is-a-key-so-there-can-be-no-rename).
- **The needle is `Pattern.quote`d**, so a stray `(` is an empty result rather than a 500 from `PatternSyntaxException`. Same as every other search in this project.
- **Bands are not returned**, only `bandCount`. A twelve-scheme page carrying twelve full band tables is a large response nobody reads; #7 is one call away.
- **Sorted by `name`, then `schemeVersion`** — the two that are unique together, so paging is stable and cannot put one row on two pages while another is never seen. **This is the first list in the project whose stable order needs two fields**: a school holds one name at several versions and one version string across several names, so neither alone would have served. Contrast #9 of the structure module, where `sequence` alone is unique within a year. Grouping a rulebook's versions together is the useful side effect, not the reason.
- **`?sort=` is an allowlist**: `name`, `schemeVersion`, `scaleType`, `createdAt`, `updatedAt`. **`gradeBands` is deliberately not on it** — Mongo sorts an array by its first element, so it would order schemes by whichever band happened to be entered first: a result that looks deliberate and means nothing.
- **Nothing here can 404** beyond an unknown subdomain. Unlike the term list, which resolves a `{year}` from the path, there is no parent to resolve — so an empty page means "this school has no schemes", which is a fact rather than the ambiguity an empty page for an unknown year would be.
- **Three filters and no more.** There is deliberately nothing for "schemes with a gap" — that note is recomputed per read rather than stored, so filtering on it would mean walking every band of every document in the collection — and nothing for "schemes in use", which is the query [open item 5](#5-has-this-scheme-been-used-is-a-query-across-three-collections) has not settled.
- **No gates.** A suspended school still reads its own grading rules.

<a id="e7"></a>
**[#7](#t7) · `GET /{id}`** — built

- [`grading_schemes`](../../../models/academics/grading/GradingScheme.java) — *reads*: the scheme with every band

### Request and response

<table>
<tr><th align="left">Request body</th><th align="left">Response body</th></tr>
<tr valign="top">
<td><pre>
GET /schools/current/grading-schemes/{id}

// No body.
</pre></td>
<td><pre>
200 OK — GradingSchemeResponse

{
  "gradingSchemeDocsId": "6aa1f0c2e3b04ec5e8830201",
  "name": "CBSE Percentage Grading",
  "schemeVersion": "2026.1",
  "scaleType": "PERCENTAGE",
  "maximumValue": 100,
  "bandCount": 2,
  "gradeBands": [
    {
      "gradeCode": "A1",
      "minimumValue": 91,
      "maximumValue": 100,
      "gradePoint": 10,
      "description": "Outstanding",
      "passed": true
    },
    {
      "gradeCode": "E",
      "minimumValue": 0,
      "maximumValue": 32,
      "gradePoint": 0,
      "description": "Needs Improvement",
      "passed": false
    }
  ],
  "active": true,
  "warning": "Part of this scale has no grade:
    32 to 91. ...",      // only when part of the
                         // scale has no grade
  "nextStep": "Bands are in the order they
    were written, never re-sorted. ..."
}
</pre></td>
</tr>
</table>

**Every field on the request**

| Field | Required | What it accepts, and what its absence means |
|---|---|---|
| `id` (path) | **yes** | The scheme. A retired one answers too. |

**Refusals**

| Status | Code | When |
|---|---|---|
| 400 | `TENANT_NOT_RESOLVED` | no school is signed in for this request |
| 404 | `SCHOOL_NOT_FOUND` | the signed-in school does not exist |
| 404 | `GRADING_SCHEME_NOT_FOUND` | no scheme with that id in this school — a malformed id included |

- **Bands in stored order**, which is the order they were written in — see #1.
- **Carries the same gap `warning` #1 returned**, recomputed rather than stored. A school that ignored the warning on create should still see it every time it looks, and storing it would mean a stale sentence surviving a later fix.
- **Which is why `gapWarning` takes stored bands rather than a request** — the one check in `GradingHelper` that does. Building it that way gives one signature instead of an overload per caller, and means #1 and #7 compute the warning from exactly the same input: the document. #1 was changed to call it *after* the save for that reason.
- **A malformed id is a `404`, not a `500`.** `findByIdAndSchoolId` matches nothing rather than failing to parse, so `/grading-schemes/not-an-id` answers `GRADING_SCHEME_NOT_FOUND` like any other miss.
- **Scoped by `schoolId` even though a MongoDB id is globally unique** — another school's id is a real id, and a school reading another school's grade boundaries is a leak nothing else would catch. Unlike a term there is no second key to scope by, so this cannot 404 for "wrong year", only for "not yours".
- **Answers for an inactive scheme.** See #4.

<a id="e8"></a>
**[#8](#t8) · `GET /{id}/resolve?value=`** — built

- [`grading_schemes`](../../../models/academics/grading/GradingScheme.java) — *reads*: `scaleType`, `maximumValue`, `gradeBands`

### Request and response

<table>
<tr><th align="left">Request body</th><th align="left">Response body</th></tr>
<tr valign="top">
<td><pre>
GET /schools/current/grading-schemes
    /{id}/resolve?value=94   // REQUIRED, a number
</pre></td>
<td><pre>
200 OK — GradeResolutionResponse

{
  "gradingSchemeDocsId": "6aa1f0c2e3b04ec5e8830201",
  "schemeName": "CBSE Percentage Grading",
  "schemeVersion": "2026.1",
  "scaleType": "PERCENTAGE",
  "maximumValue": 100,
  "value": 94,
  "gradeCode": "A1",
  "gradePoint": 10,
  "description": "Outstanding",
  "passed": true,
  "bandMinimumValue": 91,
  "bandMaximumValue": 100,
  "nextStep": "Resolved under 'CBSE Percentage
    Grading' version 2026.1. ..."
}
</pre></td>
</tr>
</table>

**Every field on the request**

| Field | Required | What it accepts, and what its absence means |
|---|---|---|
| `id` (path) | **yes** | The scheme. A retired one resolves too. |
| `value` | **yes** | A number. Must be between zero and the scheme's `maximumValue`. |

**Refusals**

| Status | Code | When |
|---|---|---|
| 400 | `TENANT_NOT_RESOLVED` | no school is signed in for this request |
| 404 | `SCHOOL_NOT_FOUND` | the signed-in school does not exist |
| 400 | `MISSING_PARAMETER` | no `?value=` |
| 400 | `INVALID_PARAMETER` | `?value=` is not a number |
| 404 | `GRADING_SCHEME_NOT_FOUND` | no scheme with that id in this school — a malformed id included |
| 409 | `SCHEME_NOT_RESOLVABLE_BY_VALUE` | the scheme is `DESCRIPTOR` — a descriptor grade is chosen, not computed |
| 400 | `VALUE_OUTSIDE_SCALE` | the value is above `maximumValue` or below zero |
| 404 | `GRADE_NOT_RESOLVABLE` | the value lands in a gap between bands — the message names the bands on either side |

- **Writes nothing.** It is arithmetic over one document, which is why it is a `GET` with the value in the query string rather than a `POST`.
- **The whole reason #1's rules are worth enforcing**, and the reason it is in phase 1: a band set that validates but resolves wrongly is the failure mode a create-only module cannot detect.
- **In order**: the scheme must be resolvable by value at all (`409 SCHEME_NOT_RESOLVABLE_BY_VALUE` for `DESCRIPTOR`), the value must be inside the scale (`400 VALUE_OUTSIDE_SCALE`), and then a band must cover it (`404 GRADE_NOT_RESOLVABLE`).
- **A gap is a `404`, not a `409`.** The caller asked for the grade at `90.5` and there is none — that is a thing not found, and the message names the two bands it falls between so the school can see the hole in its own table.
- **Both bounds inclusive**, so a value equal to a boundary resolves to the band that declares it. Overlaps being refused at write is what makes that unambiguous.
- **Returns the whole band**, not just the code: `gradeCode`, `gradePoint`, `description`, `passed`. A caller that has to make a second call to find out whether the grade was a pass would be a design that guaranteed two round trips per mark.
- **And the band's own bounds plus the scheme that answered.** The bounds let a caller show *why* this grade was chosen; the `schemeName`/`schemeVersion` pair is there because **the same mark resolves differently under another version**, which is the entire reason versioning exists. A stored result recording "82 → A2" without saying which rulebook said so cannot be checked later.
- **A retired scheme resolves.** `active` governs what is *offered* for new work; reprinting a 2026 report card means reading the 2026 rules.
- **`?value=abc` and a missing `?value=` are both `400`**, never a 500 — Spring's converter refuses before the service is reached.

<a id="e9"></a>
**[#9](#t9) · `GET /{id}/versions`** — planned

- [`grading_schemes`](../../../models/academics/grading/GradingScheme.java) — *reads*: the scheme, for its `name`
- [`grading_schemes`](../../../models/academics/grading/GradingScheme.java) — *reads*: every scheme in this school with that `name`

### Request and response

<table>
<tr><th align="left">Request body</th><th align="left">Response body</th></tr>
<tr valign="top">
<td><pre>
GET /schools/current/grading-schemes
    /{id}/versions

// No body.
</pre></td>
<td><pre>
200 OK — planned: every version of this
scheme's rulebook, oldest first by
schemeVersion. Not paged.
</pre></td>
</tr>
</table>

**Every field on the request**

| Field | Required | What it accepts, and what its absence means |
|---|---|---|
| `id` (path) | **yes** | Any one version of the rulebook. The answer is found by its `name`. |

**Refusals**

| Status | Code | When |
|---|---|---|
| 400 | `TENANT_NOT_RESOLVED` | no school is signed in for this request |
| 404 | `SCHOOL_NOT_FOUND` | the signed-in school does not exist |
| 404 | `GRADING_SCHEME_NOT_FOUND` | no scheme with that id in this school — a malformed id included |

- **Addressed by id, answered by name.** The caller has an id — from a report card, say — and wants the rulebook it belongs to. Requiring them to know the name first would make this endpoint useless to the one caller that needs it.
- **Which is exactly what [open item 4](#4-name-is-a-key-so-there-can-be-no-rename) protects.** A rename breaks this endpoint and nothing else, silently, by splitting one rulebook's history into two.
- **Oldest first, by `schemeVersion`** — a string sort, so a school numbering `2026.1`, `2026.2`, `2026.10` gets `2026.10` in the middle. Documented rather than solved: the alternative is parsing a version string whose format is the school's, not ours.
- **Not paged.** A rulebook has versions in the low single digits, and unlike the term list there is no plausible school with twelve.
