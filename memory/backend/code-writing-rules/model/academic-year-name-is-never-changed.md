---
name: academic-year-name-is-never-changed
description: An academic year's name (such as "2026-2027") is the key other collections store, so it can never be renamed after it is made.
metadata:
  type: project
---

# An academic year's name is never changed

`AcademicYear.name`, such as `"2026-2027"`, is unique in a school, and it is **what other collections
store** in their `academicYear` field (`SchoolClass`, `StudentAcademicRecord`, `DailyTimetable` and
more). The owner chose the name over the document id on purpose, because it is easy to read.

The field on those collections is called `academicYear`, not `academicYearDocsId`, because it holds a
name, not an id. The addresses use it too: `/schools/current/academic-years/{name}/...`.

## Why

Renaming a year would cut off every record that points at it. Nothing would fail; those records
would just stop matching any year.

## What it means when writing code

- Once a year is made, its `name` is read-only. An update must refuse a name change.
- Never suggest renaming a year as a fix.
- Find a year by school + name.
