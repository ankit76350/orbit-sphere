---
name: a-code-is-never-edited
description: A record's code (headCode, structureCode, subjectCode, sectionNo) is its key and other records copy it, so no update endpoint ever changes it; the same value sent back is ignored, a different one is 400 <THING>_CODE_FIXED, and the tester's edit box has no code box.
metadata:
  type: project
---

# A code is never edited

**Decided by the owner on 2027-01-01**, when the fee head edit api (finance #4) was built. It had let
the code change while no bill used the head; the owner said the code must never be editable, and the
api was changed the same day.

A **code** is the short key a person types when they add a record: `headCode` on a fee head,
`structureCode` on a fee structure, `subjectCode` on a subject, `sectionNo` on a section. It is the
same idea as [[academic-year-name-is-never-changed]]: other records keep their **own copy** of it (a
bill's lines carry the head's code, a fee structure names its heads by code), and people learn it by
heart. Once the record is made, the code is fixed.

## Why

Changing a code would make the record and everything that copied the code disagree. Nothing would
fail; old bills would just name a code that no head has any more, and a person who knew the old code
would look for a record that seems gone.

## What it means when writing code

- **The update request keeps the code field only to refuse it.** The same value as the record has
  (compared after trim and upper-case) is ignored, so a form may send the whole record back. A
  different value is `400 <THING>_CODE_FIXED` with a message that names the current code and says
  what to do instead: "switch this one off and add a new one with the code you want". Do not leave
  the field out of the request, since an unknown field is quietly dropped and the form never learns.
- **The service never calls `set…Code` in an update method.** Only the create method sets it.
- **The README's field table** for the edit endpoint says: the code it has → ignored; a different
  one → `400 …_CODE_FIXED`. The error list names the code.
- **The tester's edit box has no code box.** The code is shown as plain text in the box's
  description, with "the code never changes". Never a greyed-out or read-only box (see
  [[never-disable-a-control]]). One example and one Postman case send a different code and expect
  the 400.
- **The web's edit form** shows the code as text, never as a field.
- To change a code for real: switch the old record off (`active: false`) and add a new one.
