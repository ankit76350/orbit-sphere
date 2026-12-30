# Backend Service Code Writing Rules

**Project-wide convention (set 2026-09-09):** how the code under
`backend/src/main/java/com/orbitastra/backend/services` is laid out, and what may call what.

Each module has its own service folder — for example `services/core`, `services/plans`.

## Folder structure

Each module contains:

| | |
|---|---|
| main service files | the main business logic |
| `utils/` | utility classes used by the main service |
| `helper/` | **only one helper file**, with the common helper methods both the main service and the utils use |

Example: `services/plans/helper/PlansHelper.java`

```
services/plans/
├── PlanDefinitionService.java          main service
├── PlatformSubscriptionService.java    main service
├── SchoolSubscriptionService.java      main service
├── utils/
│   ├── PlanDefinitionServiceUtils.java
│   ├── PlatformSubscriptionServiceUtils.java
│   └── SchoolSubscriptionServiceUtils.java
└── helper/
    └── PlansHelper.java                ONE file, shared by the services and the utils
```

## Naming the helper

Name it after the **module**, not after one of the things it happens to do —
`plans/helper/PlansHelper.java`. It was `PlanValidator` at first, which stopped being true as
soon as it held `resolvePlanCode` and `normalizePlanCode`: those work out what a code should be
rather than checking anything. The helper is where whatever the module shares ends up, so a name
that describes one category of method will date.

The field is `helper` in every service and utils file. There is exactly one per module, so
nothing is ambiguous: `helper.validatePrice(...)`, `helper.normalizePlanCode(...)`.

## Method calling rules

**1. Main service → its own utils only.** A main service method may call its own module's utils
methods, and the methods on the module's single helper file.

**2. Utils → helper only.** A utils method may call helper methods. A utils method must **never**
call another utils method.

**3. Helper → independent.** Helper methods must not call other helper methods. Each helper
method stands on its own and is reusable.

**4. No cross-module utility calls.** A module's main service and utils use only their own
module's `utils/` and `helper/`, unless it is explicitly needed.

## Goal

Keep service code simple, modular and easy to understand:

```
Main Service  →  Utils  →  Helper
```

The dependency direction is never reversed, and never chained between utils or between helpers.

## The rules govern the PUBLIC methods

A `private` method inside a utils or helper class is an implementation detail, not part of what
the rest of the code can call — so two public methods in one class sharing a private one is fine.
`CoreHelper.validateHolidayWithinYear` and `validateDateWithinYear` both use a private
`isWithinYear`; `DefaultRoles.forSchool` uses two private permission builders. Applying the rule
to those would mean duplicating them, which is worse code and breaks "no duplicated logic".

What the rules are about is the calls one class makes into another: a service reaching into
utils, utils reaching into the helper, and nothing reaching sideways or back.

## What this rules out, and why it matters

- **A utils method calling another utils method** turns "what does this endpoint do" into a trail
  to follow. Each utils method should be readable on its own.
- **A helper method calling another helper method** is the same problem one level down, and the
  helper is the layer everything else depends on — a chain there is felt everywhere.
- **Merging `utils/` into the helper file** breaks the shape. The helper is for what is genuinely
  common to the whole module; per-service logic belongs in that service's own utils file. One
  giant helper is the thing this structure exists to avoid.

## Settled: what to do when two utils methods need each other

`validatePeriodStartIsTodayOrLater` needed `startOfTodayInSchoolZone`, and both were utils
methods — so one called the other, breaking rule 2.

**Fixed by moving the shared piece out of the module entirely**, into `common/time/Dates` as
`Dates.startOfTodayIn(zone)`. That is the third way out, and usually the right one: if two utils
methods need the same thing and it is not specific to this module, it belongs in `common/`. A
utils method calling `Dates` or `ApiException` is not "calling another utils method" — those are
shared infrastructure, and every utils method already calls them.

It also removed a duplication: `startOfTodayInSchoolZone` resolved a timezone with a UTC fallback
in exactly the same lines `Dates` already had privately, so a rendered date and a date comparison
could have disagreed about the zone.

The other two ways out, for when the shared piece *is* module-specific: inline it into the one
caller, or have the main service call it and pass the result in.

## Database work stays in the main service method (added 2026-12-17)

**Every read and write of the database is written in the service method itself**, under its
`//! Step N`. It is not moved into `utils/`, even when several saves belong together.

| Where | What goes there |
|---|---|
| main service method | every `find…`, `save`, `delete`, with its `// TODO:` marker |
| `utils/` | checks (validation) and small jobs: tidying a phone, making a code, filling in an object |

**`@Transactional` goes on the service method**, such as `signUp()`, when it writes more than one
document. Not `TransactionTemplate`, and not a separate save method in utils.

**Why:** you can read one method and see everything it does to the database.

An email or anything else that cannot be undone goes last in the method, after every save.

Set for `AuthService`. Older utils that read the database have not been changed.

## No handwritten constructors (added 2026-12-17)

Use `@RequiredArgsConstructor` with `private final` fields for other classes, and put `@Value` on top
of the variable for a setting. Example: `common/mail/EmailSender.java`.

A `@Value` variable **cannot be `final`**, and it is empty until Spring has filled it, so read it in a
method or in `@PostConstruct`, never in a constructor.

## Throw the exception where it happens (added 2026-12-22)

Write `throw ApiException.badRequest("CODE", "message")` at the place it is needed, even when the same
refusal is thrown in two places. Do not make a small method that only builds an exception.

**Why:** you see the code and the message right where the request is refused, without jumping to
another method.

## A service file holds only its endpoint methods (added 2026-09-24)

A `…Service.java` file contains **nothing but its public endpoint methods**. Every other named method
moves to the module's `utils/<Name>ServiceUtils.java`, whatever it is: a check, a small job that turns
a status into a sentence, a response builder. It does not matter how many callers it has.

The owner's words: *"In every service file there will be only main service functions, and all the
extra functions should be placed into the utils."*

**Why:** a service file that is only its endpoints reads straight down, one endpoint after another.

**How it fits the other rules on this page:**

- **Database calls still stay in the endpoint method** (see "Database work stays in the main service
  method" above). Only the non-database work moves to utils.
- **Utils still never call each other.** If a moved method needed a sibling, the endpoint calls the
  sibling and passes the result in as a parameter. Sometimes that means a four-line lookup appears
  twice in utils. That is the accepted price.
- **Logic for one endpoint can stay inline** inside that endpoint, as a `//! Step N` block, even when it
  is long. Do not make a named method only to tidy the file. A named method with one caller, whose
  `Used by:` would list one endpoint, is usually not needed.
- After writing a service, every `private` method in it is a mistake: move it to utils, make it
  `public`, and give it a `Used by:` list.
- Every utils and helper method is declared at **one level of indent** (four spaces). A method
  declared deeper once hid a broken rule from every check. `new-api-tester/smoke-test.mjs` checks both
  that no helper calls another and that each sits at one indent.
