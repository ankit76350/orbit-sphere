---
name: gates-go-in-the-controller
description: ActionGate checks are called in the controller method under //! Gate N banners, never in the service, even if the service reads the same document again.
metadata:
  type: project
---

# Gates go in the controller

**Set on 2026-09-10.**

`ActionGate` checks ("is the school live", "is it paying", "is the year running", "is the caller a
school admin") are called in the **controller** method, each under its own banner:

```java
//! Gate 1 — is the school itself live ---------------------------------------------
//! Gate 2 — is the school paying --------------------------------------------------
School school = currentSchool.require();
gate.requireActiveSchool(school);
gate.requireUsableSubscription(school);
```

Never in the service.

## Why

Then the checks sit right at the endpoint they protect, so anyone adding or reading an endpoint sees
them. In the service they would be buried under a `//! Step 1`, in a file people read for what it
saves, not for what it refuses.

## What it means when writing code

- If a gate needs a document the controller does not have, add an overload to `ActionGate` that reads
  it, such as `requireYearMarkedAsRunning(School, String name)`.
- Accept the extra read: the service may read the same document again. That cost is chosen on purpose.
- Do not move a gate into the service to save the read, and do not make the controller call a
  repository.
- Do not hide a gate in a private helper method in the controller. Each endpoint calls its own gates,
  even when three endpoints look the same.
