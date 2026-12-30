---
name: phone-verification-later
description: Phone already works as a sign-in login but is never proved by SMS; the owner wants SMS verification later, before launch. Don't build it unasked.
metadata:
  type: project
---

# Phone numbers are not verified yet

**Decided on 2026-12-22.** Sign-in (identity #4) accepts an email **or** a phone. Only the email is
proved, with a 6-digit code. The phone is typed at sign-up and never checked, because SMS costs money
and India needs DLT registration first. The owner said: keep it as it is, phone verification comes later.

## Why it matters

An unproved phone may belong to someone else. It could sign in to the wrong account, or block the real
owner's sign-up with `LOGIN_TAKEN`.

## What it means when writing code

- Do not build SMS verification unless asked, but **raise it before launch** and when working on phone
  sign-in or sign-up.
- The planned fix: an SMS code sets `phoneVerifiedAt`. Sign-in treats a phone without
  `phoneVerifiedAt` as unknown. The unique phone index then counts only proved phones.
- Written up under "The phone is never proved" in `controllers/identity/README.md`.
