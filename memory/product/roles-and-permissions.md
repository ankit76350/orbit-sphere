---
name: roles-and-permissions
description: How roles and permissions work in a school — the six starting roles and what each may do, how a role is read, and how the check works. Agreed 2026-12-30; the check itself is not built yet.
metadata:
  type: project
---

# Roles and permissions

**Agreed on 2026-12-30.** This page is the one place that says who may do what inside a school.
When the code and this page disagree, fix one of them so they match again.

**What is built and what is not:**

- Built: the `roles` document, `roleKeys` on each membership, and **the six starting roles below**
  (2026-12-30, in `services/core/utils/DefaultRoles.java`). Every new school gets all six. A school set
  up earlier gets the missing ones when the platform runs **Complete provisioning**
  (`POST /platform/schools/{id}/complete-provisioning`) on it once.
- **Not built yet, on purpose:** the check that refuses somebody whose role does not allow an action.
  **In phase 1, any signed-in active member can use every school page** ([phase-1-plan](phase-1-plan.md)).
  The owner decides the permissions just before deployment, after homework and invoices are built,
  and the tables below may change then. Only the staff access endpoints (identity #12, #15, #16)
  check for SCHOOL_ADMIN today.

---

## The three things involved

| Thing | Where it lives | What it answers |
|---|---|---|
| **The plan** | `plan_definitions.features` | How much the school may use: students, messages, storage. **Every school gets every part of the app** ([plans-give-every-feature-with-limits](plans-give-every-feature-with-limits.md)), so the plan never decides who may do what. |
| **The roles** | `roles`: one document per school, holding a list of roles | What a role is allowed to do. |
| **The membership** | `school_memberships.roleKeys`, such as `["TEACHER"]` | Which roles one person holds in this school. |

A person can be in two schools with different roles. That is why roles sit on the membership, not
on the login.

---

## How to read a role

A role is a list of **permissions**. Each permission is one sentence:

> In **this part of the app**, this role may do **these actions**, to **this many records**.

- **Part of the app** (`AppModule`, 37 of them): STUDENTS, ATTENDANCE, FEES_BILLING, PAYROLL,
  HEALTH and so on. They are split finely on purpose. A teacher may see a child's timetable but not
  their health notes. The person who raises a fee bill should not be the one who allows a discount.
- **Actions** (`PermissionAction`):
  - `VIEW`: open and read;
  - `CREATE`: add new;
  - `EDIT`: change;
  - `DELETE`: archive or remove;
  - `APPROVE`: allow or refuse what somebody else raised;
  - `EXPORT`: download as a file.
- **How many records** (`DataScope`):
  - `OWN`: only about themselves, such as a parent's own children;
  - `ASSIGNED`: the classes, sections or students they are given;
  - `SCHOOL`: everyone in the school.

**A part of the app that a role does not list means nothing is allowed there.** We never store
"no access" rows.

---

## The rules

1. **Somebody with two roles gets both.** If either role allows an action, it is allowed. If both
   allow it at different scopes, the wider scope wins.
2. **The six starting roles are given to every new school** by school setup (identity #8, through
   `completeProvisioning` and `services/core/utils/DefaultRoles.java`). Each school gets its own
   copy, so one school changing its roles never touches another.
3. **The six can never be deleted, and their `roleKey` never changes** (`systemManaged: true`).
   Memberships hold the key, so renaming it would quietly cut people off.
4. **SCHOOL_ADMIN cannot be edited at all.** A school that narrows its own admin can lock itself
   out. The school can change the name, description and permissions of the other five.
5. **A school can add its own roles**, such as Librarian, Transport Manager, Hostel Warden, Store
   Keeper or HR. A role it adds can be switched off (`active: false`) but is not deleted, so old
   memberships still read clearly.
6. **"Class teacher" is not a role.** It is a teacher who is assigned a section. The `ASSIGNED`
   scope already covers it.
7. **Schools set up before the six existed get the missing roles added** when this is built. Only
   missing ones are added. Nothing a school has changed is overwritten.

---

## The six starting roles

### 1. `SCHOOL_ADMIN`: School Administrator

The owner, and anyone they trust to run the school's account.

**Everything, on every part of the app, for the whole school.** All six actions, `SCHOOL` scope.
This is the only role that can invite people, change roles, change school settings and see the
subscription.

### 2. `PRINCIPAL`: Principal

The head. Sees everything, runs the academic side, and allows what others raise. Does not manage
the school's account.

| Part of the app | Actions | Scope |
|---|---|---|
| Every part except `SUBSCRIPTION` and `USER_ACCESS` | VIEW, EXPORT | SCHOOL |
| `USER_ACCESS` (who can use the school) | VIEW | SCHOOL |
| `ACADEMICS`, `TIMETABLE`, `EXAMINATIONS` | also CREATE, EDIT, APPROVE (such as publishing report cards) | SCHOOL |
| `ADMISSIONS` | also APPROVE (offers) | SCHOOL |
| `STAFF` | also APPROVE (leave) | SCHOOL |
| `FEES_CONCESSIONS`, `FEES_AID` | also APPROVE (discounts and scholarships) | SCHOOL |
| `PAYROLL`, `PROCUREMENT_PAYMENTS` | also APPROVE (salaries and vendor payments) | SCHOOL |
| `CONDUCT` | also CREATE, EDIT, APPROVE | SCHOOL |
| `NOTIFICATIONS` | also CREATE | SCHOOL |
| `GALLERY` | also APPROVE (publishing photos) | SCHOOL |

### 3. `TEACHER`: Teacher

Their own classes only.

| Part of the app | Actions | Scope |
|---|---|---|
| `ATTENDANCE` | VIEW, CREATE, EDIT | ASSIGNED |
| `HOMEWORK` | VIEW, CREATE, EDIT | ASSIGNED |
| `EXAMINATIONS` (marks) | VIEW, CREATE, EDIT | ASSIGNED |
| `CONDUCT` (recording an incident) | VIEW, CREATE | ASSIGNED |
| `NOTIFICATIONS` (messages to their class's parents) | VIEW, CREATE | ASSIGNED |
| `GALLERY` (uploading photos; publishing is the principal's) | VIEW, CREATE | ASSIGNED |
| `TIMETABLE` | VIEW | ASSIGNED |
| `STUDENTS` | VIEW | ASSIGNED |

No fees, no staff records, no pay, no health notes.

### 4. `ACCOUNTANT`: Accountant

The fee desk and the school's accounts. Raises and records money; does not allow discounts or
release payments alone.

| Part of the app | Actions | Scope |
|---|---|---|
| `FEES_BILLING` (fee structures, bills) | VIEW, CREATE, EDIT, EXPORT | SCHOOL |
| `FEES_PAYMENTS` (taking payments, refunds) | VIEW, CREATE, EDIT, EXPORT | SCHOOL |
| `FEES_CONCESSIONS`, `FEES_AID` | VIEW, CREATE (raise a request, not approve it) | SCHOOL |
| `FEES_SETUP` (gateways, bank accounts) | VIEW | SCHOOL |
| `PAYROLL` | VIEW, CREATE, EDIT, EXPORT (not approve) | SCHOOL |
| `PROCUREMENT_PAYMENTS` (vendor bills) | VIEW, CREATE, EDIT, EXPORT (not approve) | SCHOOL |
| `STUDENTS` | VIEW | SCHOOL |
| `REPORTS` | VIEW, EXPORT | SCHOOL |

### 5. `FRONT_OFFICE`: Front Office

Reception: admissions, the gate, and first contact with parents.

| Part of the app | Actions | Scope |
|---|---|---|
| `ADMISSIONS` (inquiries, applications) | VIEW, CREATE, EDIT | SCHOOL |
| `STUDENTS` (registering a new student, updating contact details) | VIEW, CREATE, EDIT | SCHOOL |
| `GATE` (visitors, gate passes) | VIEW, CREATE, EDIT | SCHOOL |
| `DOCUMENTS` (certificates and ID cards) | VIEW, CREATE | SCHOOL |
| `NOTIFICATIONS` | VIEW, CREATE | SCHOOL |
| `ATTENDANCE` (late arrivals) | VIEW | SCHOOL |
| `TIMETABLE`, `TRANSPORT` | VIEW | SCHOOL |

### 6. `GUARDIAN`: Parent or Guardian

Their own child only. Read-mostly.

| Part of the app | Actions | Scope |
|---|---|---|
| `STUDENTS`, `ATTENDANCE`, `HOMEWORK`, `EXAMINATIONS`, `FEES_BILLING` | VIEW | OWN |
| `FEES_PAYMENTS` | VIEW, CREATE (start a payment, never change a bill) | OWN |

---

## How the check will work (built just before deployment)

1. **One central check, in the controller**, under its own `//! Gate` banner, the same way the other
   gates work: gates are called in the controller, never in the service.
   Each endpoint names what it needs, for example `ATTENDANCE, EDIT`.
2. The check reads the membership the sign-in opened (phase 5 already reads it) and the school's
   `roles` document, and joins the permissions of every role the person holds.
3. **Not allowed:** `403 NOT_ALLOWED`, with a plain message such as "Your role cannot edit
   attendance. Ask your school admin."
4. **Allowed:** the check hands back the scope (`OWN`, `ASSIGNED` or `SCHOOL`). The service uses it to
   narrow what it reads. **Scope only ever narrows, never widens.**
5. Reading the `roles` document adds one small database read per request. It is one document per
   school, so it stays small.
6. The permissions a person has are also sent to the web app (through who-am-I), so the screens hide
   what the person cannot do. **The screen hiding a button is never the protection; the backend check
   is.**

## What this means when writing code

- A new endpoint names the part of the app and the action it needs. Never check a role **name**
  (such as "is this a TEACHER") in an endpoint. Check the permission, so a school's own roles work too.
- The one exception that exists today is the staff access gate (`requireSchoolAdmin`), which checks
  SCHOOL_ADMIN by name. It moves to `USER_ACCESS` permissions when the central check is built.
- A new part of the app is added to `AppModule`, and this page says which starting roles get it.
- When a starting role changes, change `DefaultRoles.java` and this page in the same change.
