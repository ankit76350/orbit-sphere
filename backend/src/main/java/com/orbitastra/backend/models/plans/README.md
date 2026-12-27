# SaaS plan and subscription model mapping

This package controls which SaaS plan one school uses. It is separate from the
school's operational finance and student-fee modules.

## Relationship overview

```text
PlanDefinition (platform level)
  |
  | PlanDefinition.id
  v
SchoolSubscription (school owned)
  |
  +--> SubscriptionHistory[]
  |
  +--> SubscriptionInvoice[]
          |
          +--> SubscriptionPayment[]
          +--> PaymentAttempt[]
          +--> BillingWebhookEvent[] through related entity links
```

`PlanDefinition` extends `AuditedDocument` because it is shared platform
configuration. Every other top-level document extends `SchoolBase`.

## PlanDefinition — `plan_definitions`

Represents one immutable public or private SaaS plan. **One code, one document**: there is no
version number, and a plan that needs a new price is a new plan with a new code.

| Field | Meaning and mapping |
|---|---|
| `planCode` | The plan's identity, such as `PREMIUM`. Unique (`plan_code_uniq`), derived from the name at create, never changes. Two plans may share a `name`; they never share a code. |
| `name` | Display name. |
| `description` | Plan description. |
| `status` | Draft, active, or retired publication state. |
| `billingCycle` | Default billing recurrence offered by the plan. |
| `listPrice` | Default price stored as MongoDB Decimal128. |
| `currencyCode` | ISO 4217 currency code such as `INR`. |
| `maxStudents` | Default active-student capacity. |
| `maxUsers` | Default active-user capacity. |
| `effectiveFrom` | First date/time when this plan may be sold. |
| `effectiveUntil` | Last date/time when this plan may be sold. |
| `publiclyAvailable` | Whether schools can select the plan without a private quotation. |
| `features` | Embedded PlanFeature feature access. Set as a whole list by the API, never one at a time — a plan is priced as a set. |

`effectiveFrom` and `effectiveUntil` belong to the plan. They do not represent a
school's current subscription period.

A published plan is immutable. A material price, capacity or feature change is a
**new plan with a new code**, and the name may be the same:

```text
planCode = PREMIUM        name = Premium   listPrice = 49999   status = RETIRED
planCode = PREMIUM_2027   name = Premium   listPrice = 54999   status = ACTIVE
```

Existing subscriptions continue to reference the plan they contracted, by
`planDefinitionDocsId`, and the old plan is retired when it stops being sold.

**The plan version was removed on 2026-12-27.** Until then a plan was keyed by
`planCode` + `planVersion`, every URL and lookup carried both, and the second key
was always `1` because nothing ever made a version 2. One code already identified
the plan, so the version went. The unique index is now `plan_code_uniq` on
`{planCode: 1}`; it replaced `plan_code_version_uniq` on the pair, and **the old
index has to be dropped by hand in Atlas** — auto-index-creation is off. Documents
written before that date keep a stale `planVersion` field, which Spring ignores on
read; nothing needs migrating.

## PlanFeature — embedded

Represents one feature feature access inside a PlanDefinition.

Read one row as a sentence: *this plan includes X, up to N of Y, and does Z when the school goes
past it.*

| Field | Meaning |
|---|---|
| `featureCode` | Which capability. One of [`FeatureCode`](enums/FeatureCode.java) — a fixed list of 24, not free text. |
| `enabled` | Whether the plan includes it. `false` deliberately lists it as excluded, so a comparison table can show a cross rather than omitting the row. |
| `usageLimit` | How much is included. Null means no numeric limit. |
| `usageMetric` | What that number counts, from [`UsageMetric`](enums/UsageMetric.java). Copied from the feature, never sent by a caller. Null whenever `usageLimit` is null. |
| `overagePolicy` | Block, warn, allow, or charge after reaching the limit. |

**`featureCode` was a `String` until 2026-09-03.** That accepted `STUDNET_MANAGEMENT` without
complaint: the plan looked right on every screen while the feature access service, asking for
`STUDENT_MANAGEMENT`, found nothing and locked the school out of what they had paid for. A
feature code points at behaviour in this codebase rather than at anything a user invents, so the
set is closed and belongs in an enum. Add constants, never rename one — the name is stored in
every plan already sold.

**Each feature declares the metric it is measured in**, so `usageMetric` is copied in rather than
chosen: `TRANSPORT` counts `VEHICLES`, `STUDENT_MANAGEMENT` counts `ACTIVE_STUDENTS`. "Student
management limited to 2000 gigabytes" is not refused by a rule — it cannot be written down. A
feature with no metric has nothing to count, so a `usageLimit` on it is refused: `ATTENDANCE` is
included or it is not.

**The metric is stored, not derived on read.** A published plan is immutable, so if a
feature's metric were ever changed, a plan sold last year must keep meaning what it meant when it
was sold.

Maximum users and students belong to PlanDefinition rather than PlanFeature
because they are core subscription capacities.

## SchoolSubscription — `school_subscriptions`

Stores contracted plan terms and the current commercial state for one school.

| Field | Meaning and mapping |
|---|---|
| `schoolId` | Inherited link to `School.id`. |
| `subscriptionNo` | School-scoped business number. |
| `planDefinitionDocsId` | Link to `PlanDefinition.id` — the immutable plan the school contracted. Indexed on its own as `subscription_plan_idx`, the one index here that is not school-scoped, so the platform can count who is on a plan. It replaced `subscription_plan_version_idx` on `{planDefinitionDocsId, planVersion}` on 2026-12-27; the old index has to be dropped by hand. |
| `status` | Trial, active, past due, suspended, cancelled, or expired. |
| `billingCycle` | Contracted recurrence, which may differ from the public default. |
| `currentPeriodStart` | Start of the current service/billing period. |
| `currentPeriodEnd` | End of the current service/billing period; also the trial end when status is `TRIAL`. |
| `autoRenew` | Whether renewal should be attempted. |
| `contractedPrice` | Negotiated period price stored as Decimal128. |
| `currencyCode` | Currency applying to the contracted price. |
| `maxStudentsOverride` | Optional negotiated capacity replacing PlanDefinition.maxStudents. |
| `maxUsersOverride` | Optional negotiated capacity replacing PlanDefinition.maxUsers. |
| `billingCustomerReference` | External payment-provider customer id. |
| `reasonForChanges` | Why the subscription was last changed, written by #14 on every edit and overwritten each time. #14 **requires** a reason, so an edited subscription always carries one — null here means nothing has ever edited it. The trail of all of them is `subscription_history`. Replaced `cancelledAt` and `cancellationReason` on 2026-09-07: the date duplicated the `CANCELLED` history row's `effectiveAt`, and a reason that only existed for cancellations left every other change unexplained. |
| `current` | Marks the one subscription currently selected for the school. |

The current subscription is found with:

```text
schoolId = School.id
current = true
```

The partial unique index guarantees at most one current subscription per school.

Effective capacities are:

```text
effectiveMaxStudents =
  maxStudentsOverride != null
    ? maxStudentsOverride
    : PlanDefinition.maxStudents

effectiveMaxUsers =
  maxUsersOverride != null
    ? maxUsersOverride
    : PlanDefinition.maxUsers
```

Plan/subscription fields are intentionally not copied into School.

## SubscriptionHistory — `subscription_history`

Append-only audit history of changes to a SchoolSubscription.

| Field | Meaning and mapping |
|---|---|
| `schoolSubscriptionDocsId` | Link to SchoolSubscription.id. |
| `eventType` | Type of commercial transition. |
| `previousStatus` | Status before the event; null on initial creation. |
| `newStatus` | Status after the event. |
| `previousPlanDefinitionDocsId` | Previous plan id when the plan changes. |
| `newPlanDefinitionDocsId` | New plan id when the plan changes. |
| `source` | Origin such as `ADMIN_PORTAL`, `BILLING_JOB`, or gateway name. |
| `sourceEventId` | Optional external idempotency key. |
| `reason` | Human-readable explanation. |
| `performedByDocsId` | Acting identity/account; null for automated events. |
| `effectiveAt` | Business-effective event time. |

There is no `sequenceNo`. Events are ordered by `effectiveAt` and audit creation
time. A unique provider `source + sourceEventId` prevents duplicated external
events.

History events should not be edited or deleted during normal operations.

## Status workflow

```text
TRIAL -> ACTIVE
ACTIVE -> PAST_DUE -> ACTIVE
PAST_DUE -> SUSPENDED -> ACTIVE
ACTIVE/TRIAL/PAST_DUE -> CANCELLED
ACTIVE/CANCELLED -> EXPIRED at the final period end
```

Allowed transitions, grace periods, renewal rules, and access enforcement belong
to the subscription service.

## Validation responsibility

The models retain only essential required fields: identities, statuses, plans,
billing cycles, prices, currencies, capacity defaults, current flags,
and effective event timestamps.

Request DTOs and services validate:

- positive prices, capacities and limits;
- ISO currency and feature-code formats;
- date ordering and effective-date overlap;
- allowed status transitions;
- current-subscription replacement transactions;
- plan immutability — a published plan is never edited, a new price is a new code;
- feature/metric compatibility;
- school and referenced-document ownership;
- cancellation and trial conditions.

MongoDB indexes and collection validators should be deployed through controlled
database migrations.
