---
name: no-back-links-in-web
description: No "← All schools" style back link or breadcrumb at the top of a detail page in web/; the sidebar and the browser's back button are the way back. The top row of a detail page holds only its actions, right-aligned. Web only; the api-tester keeps its own navigation.
metadata:
  type: project
---

# No back links on detail pages in `web/`

**Project-wide convention (set 2026-12-27, written here 2027-01-01).** A detail page in `web/`
never has a back link such as "← All schools" or "← All plans" at the top, and no breadcrumb-style
"all X" link either. The sidebar and the browser's own back button are the way back.

## The rule

- The top row of a detail page holds **only the actions that belong to that page** (Refresh, Edit,
  Suspend, and so on), **right-aligned**. Nothing on the left.
- This applies to every area of `web/`: `public`, `platform`, `school` and `parent`.
- **Web only.** `new-api-tester/` keeps whatever navigation it has; the rule was asked for the web
  app alone.

## Why

The links were removed from the plan, school and school subscription pages on 2026-12-27 because
they doubled what the sidebar and the browser already do, and made every detail page start with a
different link. A page that starts with its own actions looks the same everywhere and keeps the UI
minimal.

## What it means when writing code

- When making a new detail page, do not add a back link, a "← All …" link or a breadcrumb.
- If one is found on an existing page in `web/`, remove it and right-align the actions that remain.
- Related: [One section per collection](one-section-per-collection.md).
