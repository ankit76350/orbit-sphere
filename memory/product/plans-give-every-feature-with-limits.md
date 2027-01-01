---
name: plans-give-every-feature-with-limits
description: Decided 2026-12-30 — every school gets every module; the plan's feature list stays, but only to carry limits on what costs real money (students, SMS, storage).
metadata:
  type: project
---

# Every school gets every feature; plans only set limits

**Decided on 2026-12-30.**

Competitors sell school software very cheaply, so every school that buys Orbit Sphere gets the whole
product. No "upgrade to unlock Library" walls.

The `features` list on `PlanDefinition` (`PlanFeature`, `FeatureCode`) **stays in the code as it is.**
It is kept for the **limits** on what costs us real money:

- number of active students (the main way to price a plan);
- SMS / WhatsApp messages;
- file storage (photos, documents, gallery).

## Why

Simpler to sell and simpler to build. But storage and messages are paid for by us, so they need a limit
on every plan.

## What this means when writing code

- Do **not** remove `FeatureCode`, `PlanFeature` or plans endpoint #34 (`feature-access`).
- Every plan we sell switches all features on.
- Do **not** build "has the school paid for this module" checks on endpoints unless the owner asks.
- The endpoints that use up a limit (adding a student, sending a message, uploading a file) ask #34
  before they go ahead.
- **Roles decide what a person may do** in the school. That is the main permission check.
