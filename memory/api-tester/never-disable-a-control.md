---
name: never-disable-a-control
description: In new-api-tester, never disable a button, action or input based on state; every request must stay reachable so its refusal can be tested.
metadata:
  type: project
---

# Never disable anything in the API tester

**Set on 2026-09-08.** `new-api-tester` is a **testing tool**, not the product. Never make a button,
action or input depend on state: no `disabled={...}`, no `readOnly={...}`, no locking a field because
the current status "would not allow" the request.

The owner's words: *"This frontend is an API testing tool, so I need to test every possible condition
and edge case by manually triggering the APIs. Keep all buttons and actions enabled at all times."*

## Why

A disabled button is exactly what makes a refusal impossible to test. About 27 of them once hid real
`4xx` answers the owner needed to see.

## What it means when writing code

- Still work out the condition, and **show** it as a hint, a banner or a button label ("Cannot renew
  yet"). The button stays clickable.
- The one exception is the `Button`'s own `busy` guard in `components/ui/Kit.jsx`, which stops a
  double click sending the same write twice.
- Every write has a typed `version` box, so a wrong version can be sent on purpose.
- `npm test` (`smoke-test.mjs`) fails if any file under `src` uses `disabled=` or `readOnly`.

This rule is for the tester only. In the real web app (`web/`), a disabled action is greyed out with a
tooltip saying why (see `CLAUDE.md`).
