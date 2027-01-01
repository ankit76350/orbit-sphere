---
name: no-fixed-weekly-off-day
description: Schools may work on Sunday and take their weekly off on any day; never assume Mon–Fri or Sunday off. Non-working days come only from the academic year's holiday list.
metadata:
  type: project
---

# Never assume which day is the weekly off

Some schools work on Sunday and take their weekly off on another day. So the weekly off is stored as
**dated holiday entries** (type `WEEKLY_OFF`) inside the school's academic year. They are made with
`POST /schools/current/academic-years/{name}/holidays/generate-weekly-off`, for any day of the week.

## Why

The weekly off is each school's own choice. Dated entries also allow one-off exceptions, such as one
working Sunday before exams.

## What it means when writing code

- Never default to "Monday to Friday" or "Sunday off", in backend logic, screens, or test data.
- The **only** source of non-working days is the academic year's `holidays` list.
- Timetables and attendance cover every date in the range except the school's own holiday entries.
