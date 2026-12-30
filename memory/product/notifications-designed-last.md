---
name: notifications-designed-last
description: The notification system (and with it fee reminders) is designed after every other module; don't build reminders or messaging inside another module.
metadata:
  type: project
---

# Notifications are designed last

**Decided on 2026-08-14.** The notification system is designed **after every other module**. The owner
knows it blocks fee reminders and chose this order anyway, so do not suggest bringing it forward.

Fee reminders (`FeeReminderLog`, `ReminderChannel`, the whole `finance/dunning/` package) were removed
on 2026-08-12. Do not add them back while working on fees.

## Why

Chasing unpaid fees is a notification job, not a billing job. Channels, scheduling and pausing should
be decided once for the whole product, not invented first by fees.

## What it means when writing code

- **Every notification in the app will go through the notification system.** No module builds its own
  messages or reminders.
- If reminders come up before notifications exist, say they are waiting for the notification system.
- When it is built, ideas worth keeping from the old fee reminder model (in git history): one row per
  student per year rather than one per reminder; reminders get stronger each time; a way to pause
  chasing a family that agreed a date to pay.
