---
name: section-identifier-is-section-no
description: A class section's key is always called sectionNo (such as "A"), never sectionCode or sectionName, in every model, index, comment and README.
metadata:
  type: project
---

# A section's key is `sectionNo`

The sections of a class live inside `SchoolClass.sections`. A section's key is **`sectionNo`**,
for example `"A"`. Never `sectionCode` or `sectionName`.

This applies to the field itself, every document that points at a section, index definitions,
comments and READMEs.

## Why

The owner chose one name for the whole project. It was renamed once before and then crept back in,
so it has to be applied on purpose.

## What it means when writing code

- Write `private String sectionNo;` and refer to it as `SchoolClass.sections[].sectionNo`.
- Before finishing a change that touches sections, search for `sectionCode|sectionName`.
- Like an academic year's name, a `sectionNo` is not renamed once records point at it.
