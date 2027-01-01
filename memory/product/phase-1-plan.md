---
name: phase-1-plan
description: Phase 1 (target end of January 2027) — build through homework and student invoices with the web app and testing, then deploy; until then any signed-in active member can do anything in their school, and role permissions are decided just before deployment.
metadata:
  type: project
---

# Phase 1 plan

**Decided on 2026-12-30.**

## The goal

Build the product up to **homework** and **student fee invoices**, with the web app (`web/`) and with
testing, by **the end of January 2027**. Then deploy. Phase 2 comes after that.

## Permissions wait until just before deployment

**For now, anyone who is signed in and is an active member of a school can do every action in that
school.** No endpoint refuses somebody because of their role.

What already protects a school today stays as it is:

- you must be signed in, with an open session (phase 5 of identity);
- your membership in that school must be `ACTIVE`, so a suspended or ended person is refused;
- the school checks: live, paying, academic year running.
- **One exception already built:** the staff access endpoints (identity #12 invite, #15 list, #16
  suspend / resume / end) are for a SCHOOL_ADMIN only.

**Just before deployment**, once homework and invoices are built, the owner decides who may do what,
role by role. The permission check described in
[roles-and-permissions](roles-and-permissions.md) is built then, not now.

## Why

The owner wants to see the whole of phase 1 working first, and then decide the permissions with the
real screens in front of them, rather than guess now and change it later.

## What it means when writing code

- **Do not add role or permission checks** to endpoints in phase 1, and do not suggest building the
  permission check before homework and invoices are done.
- The six starting roles are already given to every school, so people can be invited with a role.
  Those roles simply do not limit anything yet.
- New endpoints still use the normal gates (school live, paying, year running) and the sign-in check.
- When phase 1 is nearly done, remind the owner that permissions must be decided before deploying.
