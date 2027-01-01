---
name: when-an-api-is-put-on-a-screen
description: When an endpoint is called from a real screen in web/, the same change marks it "in web" in the module README (row, heading, legend count), adds its number to the controllers README line, and adds or extends the row in the web README screens table.
metadata:
  type: project
---

# When an API is put on a screen, the READMEs say so in the same change

**Project-wide convention (set 2026-12-26, written here 2027-01-01).** The READMEs are the record of
what is built and what the web app uses. The moment an endpoint is called from a real screen in
`web/`, three places are updated, in the same commit as the screen, never later.

## The three places

1. **The module README**, `backend/src/main/java/com/orbitastra/backend/controllers/<module>/README.md`:
   - the endpoint's table row becomes `**built** · **in web**`;
   - its section heading becomes `— built · in web`;
   - the legend's **in web** row gets the new count and names the screen, such as
     *"1 of them: the staff list, behind the staff picker when a school invites a staff member"*.
   When only part of the endpoint is used, say which part right there: `— built · in web,
   **minus the employment filters**`.
2. **The controllers README**, `backend/src/main/java/com/orbitastra/backend/controllers/README.md`:
   add the number to the line that lists what is marked **in web**, per module: *identity #1 to
   #13, #15 and #18 to #23; people/staff #7; …*
3. **The web README**, `web/README.md`: in the screens table, add a row naming the screen in plain
   words and the endpoint numbers it uses, or extend the row of a screen that already exists:
   *Public: accept a school's invite with the code and a password … | identity #13*.

The same goes for `new-api-tester/` when its marking exists in that README.

## Why

A colleague reads the README to know whether an endpoint is done, whether a screen already uses
it, and which screen to open to see it. A row left unmarked sends somebody to build a screen that
exists, or to test an endpoint by hand that the web app already proves. Doing it in the same change
is the only way it stays true.

## What it means when writing code

- Finishing a screen means: the slice, the page, the route, the nav item, and the three README
  edits. The task is not done until the READMEs say so.
- The module README's row is the contract: read it before touching the endpoint or the screen.
- When reviewing somebody's pull, check these three places for every endpoint the screen calls.
- Related: [No unnecessary API calls](frontend/no-unnecessary-api-calls.md), [One section per collection](frontend/one-section-per-collection.md).
