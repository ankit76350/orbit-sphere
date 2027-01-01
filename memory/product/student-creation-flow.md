---
name: student-creation-flow
description: A child is admitted first with guardians and no class or year; placing them in a year and class is a separate later step. Admissions carry no academic year.
metadata:
  type: project
---

# How a student is created

The flow is **inquiry → admission → student → academic record**, and the last two are separate steps.

1. **Admit the child, with their guardians.** `POST /schools/current/students` (student #1). There is
   **no class and no academic year** on this request, and no academic record is made.
   - The admission number is made by the system, never sent.
   - Guardians are matched, not blindly created: a phone number is one person in a school, so a
     sibling's father is linked, not added twice.
2. **Place the child in a year and class**, often months later:
   `POST /schools/current/academic-years/{year}/student-records` (student #14).

## Why

Placing a child is its own step, not part of who the child is. A child who is admitted but not yet
placed is a normal state, not a half-finished one. An admission is a record from before enrolment, so
it has no academic year.

## What it means when writing code

- Never make `academicYear` required when creating a student.
- Admissions (in `crm`) never store an academic year. The year is set only when the child is placed.
