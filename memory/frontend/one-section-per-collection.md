---
name: one-section-per-collection
description: When an endpoint's answer joins data from more than one collection, the screen shows one section per collection, parent first, each titled in plain words; a table keeps one row per record and groups its columns the same way. Applies to web/ and new-api-tester/.
metadata:
  type: project
---

# One section per collection

**Project-wide convention (set 2026-12-27, written here 2027-01-01).** When an endpoint's answer
carries data from two or more collections, the screen shows it as **one section per collection**,
never blended into one card. Applies to `web/` and to `new-api-tester/`.

## The rule

1. **Find the collections.** Every endpoint's README section lists them under *reads*. If more than
   one is read, the screen gets one section for each.
2. **Parent first.** The thing the person clicked on is on top, then the record that belongs to it,
   then the record that one points at. For plans #27, `GET /platform/schools/{id}/subscription`:
   the school on top, then its subscription, then the plan it is on.
3. **Plain titles.** Each section is titled by what it is in words a non-technical person knows
   (School, Subscription, Plan), never by the collection name (`school_subscriptions`).
4. **Tables.** A list keeps one row per record, but its columns are grouped in the same order, with
   a group heading over each. In `web/` the `Table` component takes `groups={[{ label, span }]}`
   for this; the "Who can sign in" page groups *In this school* (the membership) before *Their
   login* (the account).

## Why

A reader should see at a glance which record each fact comes from. A subscription's price must
never be confused with the plan's list price, nor a school fact with a subscription fact. Separate
sections make that plain without a single word of explanation.

## What it means when writing code

- Before building or changing a detail screen, read the endpoint's *reads* list in its README.
- One `Card` or `Section` per collection, parent first, in both `web/` and `new-api-tester/`.
- A table that joins collections gets column groups in parent-first order.
- Related: [Modals in web are landscape](web-modal-shape.md), [No back links in web](no-back-links-in-web.md).
