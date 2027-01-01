# controllers/identity — API plan

**Twenty-one of twenty-three are built: #1 to #11 — [sign up](#e1), [enter the code](#e2), [send a new code](#e3), [sign in](#e4), [who am I](#e5), [sign out](#e6), [stay signed in](#e7), [set up the school](#e8), [forgot password](#e9), [reset password](#e10), [change password](#e11) — [#12 invite a staff member](#e12), [#13 accept an invite](#e13), [#15 who can use this school](#e15), [#16 suspend, resume or end access](#e16), [#18 am I a platform user](#e18), with the guard on `/platform/**`, [#19 add](#e19), [#20 list](#e20), [#21 remove](#e21), [#22 reinvite a platform user](#e22) and [#23 platform sign-in with the access key](#e23).** The rest are planned and are built one at a time, in
the [build order](#build-order) below.

Mirrors [`models/identity`](../../models/identity/README.md), whose README already describes the documents and the rules
the services must enforce. **These endpoints enforce that file. They do not invent new rules.**

---

## What this module is

How a person gets into Orbit Sphere: sign up, sign in, sign out, forgot password, setting up a school,
and a school inviting its staff. **It costs ₹0**: no paid service and no SMS.

| Document | Collection | What it holds |
|---|---|---|
| [`UserAccount`](../../models/identity/UserAccount.java) | [`user_accounts`](../../models/identity/UserAccount.java) | one person's login: name, email, phone, password. **Nothing about any school.** |
| [`SchoolMembership`](../../models/identity/SchoolMembership.java) | [`school_memberships`](../../models/identity/SchoolMembership.java) | who that login is in one school, and their roles there. One row per school. |
| [`OneTimeCode`](../../models/identity/OneTimeCode.java) | [`one_time_codes`](../../models/identity/OneTimeCode.java) | a 6-digit code waiting to be used |
| [`AuthSession`](../../models/identity/AuthSession.java) | [`auth_sessions`](../../models/identity/AuthSession.java) | one signed-in device |
| [`Role`](../../models/identity/Role.java) | [`roles`](../../models/identity/Role.java) | the roles a school has. Made by [core #2](../core/README.md#e2), only read here. |

[#8](#e8) also writes collections owned by other modules: [`schools`](../../models/core/School.java), [`number_sequences`](../../models/institution/NumberSequence.java), [`school_subscriptions`](../../models/plans/SchoolSubscription.java) and [`staff`](../../models/people/staff/Staff.java).

## The flow

```text
SCHOOL OWNER
  Sign up (name, email, password) ──► 6-digit code emailed
  Enter the code ───────────────────► email proved, signed in, no school yet
  App sees "no school" ─────────────► "Set up your school" screen
  Fill in school + own details ─────► school, roles, trial, Staff record and
                                      membership (SCHOOL_ADMIN) ──► full access

STAFF
  Admin adds them (POST /staff, exists) ──► invites them ──► a code goes to their email
  New to the platform ────► code + a new password ──────► signed in
  Already has a login ────► code + their own password ──► the school is added to it

FORGOT PASSWORD
  Email + "forgot password" ──► code emailed ──► code + new password ──► signed in,
                                                 every other device signed out
  No email on the account ────► the school admin gets a code to pass on
```

## Three surfaces, and why

| Surface | Base path | Who is calling | School comes from |
|---|---|---|---|
| **Auth** | `/auth` | the person themself, signed in or not | nothing. There may be no school yet |
| **School** | `/schools/current` | a school admin managing access | the sign-in cookie, through [`CurrentSchoolResolver`](../../common/current/CurrentSchoolResolver.java) |
| **Platform** | `/platform/auth` | you, the owner of the platform | nothing |

**A person signed in with no school cannot reach `/schools/**`.** Their cookie has no `schoolId`, so
those endpoints answer `400 TENANT_NOT_RESOLVED`, as they already do today. That is the "no access until
the school is set up" rule, and it needs no new code.

**Where to try them in the API tester** (`new-api-tester/`, 2026-12-23): Identity is split three ways,
by who it is for.

| Tester page | Endpoints |
|---|---|
| Global › Identity › Sign up | #1 to #11. Everybody signs in here, platform users and staff too |
| Platform › Identity › Platform users | #18 to #22 |
| School › Identity › Staff access | #12 invite a staff member (2026-12-28), #13 accept an invite, #15 who can use this school and #16 suspend, resume or end (2026-12-29). #14 and #17 are planned and listed there |

In Postman the same split is three folders: `Identity / Sign in` (#1 to #11),
`Identity / Platform users` (#18 to #22) and `Identity / Staff access` (#12, #13, #15 and #16).

---

# The endpoints

**The numbers are #1 to #22 and they are not renumbered** (#20 to #22 were added 2026-12-23), because the code and the Postman collection
quote them.

**What the marker in the `#` column means:**

| Marker | Meaning |
|---|---|
| **built** | It exists and answers. 21 of them. |
| **in web** | The web app (`web/`) calls it from a real screen. 20 of them: sign-up, verify, resend, sign-in, me, sign-out, refresh, school setup, forgot, reset and change password, accepting an invite, platform me, platform sign-in, on the Platform users page the list, adding a platform user, sending an invite again and removing one, and on a school's Who can sign in page the list and inviting a staff member. |
| planned | Designed here and not started. A request to it returns a 404. |

## 1. Sign up and sign in · [Build order ↓](#build-order)

A person and their login. No school is needed for any of these, which is why they are under `/auth` and not
`/schools`.

| # | Method and endpoint | What this API is for | Collections it touches |
|---|---|---|---|
| <a id="t1"></a>#1 — **built** · **in web** | [`POST /auth/sign-up`](#e1) | **Sign up.** A school owner makes their own login: name, email, optional phone and a password. It has no school yet. A 6-digit code is emailed. | [`user_accounts`](../../models/identity/UserAccount.java), [`one_time_codes`](../../models/identity/OneTimeCode.java) |
| <a id="t2"></a>#2 — **built** · **in web** | [`POST /auth/verify-email`](#e2) | **Enter the emailed code.** The account becomes `ACTIVE` and the person is signed in, still with no school. | [`user_accounts`](../../models/identity/UserAccount.java), [`one_time_codes`](../../models/identity/OneTimeCode.java), [`auth_sessions`](../../models/identity/AuthSession.java) |
| <a id="t3"></a>#3 — **built** · **in web** | [`POST /auth/resend-code`](#e3) | **Send a new code**, for sign-up or a password reset. At most one a minute and five an hour. | [`user_accounts`](../../models/identity/UserAccount.java), [`one_time_codes`](../../models/identity/OneTimeCode.java) |
| <a id="t4"></a>#4 — **built** · **in web** | [`POST /auth/sign-in`](#e4) | **Sign in** with an email or phone, and a password. Opens the school used most recently. | [`user_accounts`](../../models/identity/UserAccount.java), [`school_memberships`](../../models/identity/SchoolMembership.java), [`auth_sessions`](../../models/identity/AuthSession.java) |
| <a id="t5"></a>#5 — **built** · **in web** | [`GET /auth/me`](#e5) | **Who am I.** Name, the open school, every school they belong to, and `needsSchoolSetup`, which tells the app to show "Set up your school". | [`user_accounts`](../../models/identity/UserAccount.java), [`school_memberships`](../../models/identity/SchoolMembership.java), [`schools`](../../models/core/School.java) |
| <a id="t6"></a>#6 — **built** · **in web** | [`POST /auth/sign-out`](#e6) | **Sign out** on this device. Other devices stay signed in. | [`auth_sessions`](../../models/identity/AuthSession.java) |
| <a id="t7"></a>#7 — **built** · **in web** | [`POST /auth/refresh`](#e7) | **Stay signed in.** Swaps both cookies for new ones. The app calls it quietly about every 15 minutes. | [`auth_sessions`](../../models/identity/AuthSession.java), [`user_accounts`](../../models/identity/UserAccount.java), [`school_memberships`](../../models/identity/SchoolMembership.java) |

## 2. Set up the school · [Build order ↓](#build-order)

The step between having a login and having a school.

| # | Method and endpoint | What this API is for | Collections it touches |
|---|---|---|---|
| <a id="t8"></a>#8 — **built** · **in web** | [`POST /auth/school-setup`](#e8) | **Set up my school.** Makes the school, its roles and number sequences, a free trial, the owner's Staff record and their first membership, all together. | [`schools`](../../models/core/School.java), [`roles`](../../models/identity/Role.java), [`number_sequences`](../../models/institution/NumberSequence.java), [`plan_definitions`](../../models/plans/PlanDefinition.java), [`school_subscriptions`](../../models/plans/SchoolSubscription.java), [`staff`](../../models/people/staff/Staff.java), [`school_memberships`](../../models/identity/SchoolMembership.java), [`auth_sessions`](../../models/identity/AuthSession.java) |

## 3. Forgot and change password · [Build order ↓](#build-order)

All by email, because SMS costs money.

| # | Method and endpoint | What this API is for | Collections it touches |
|---|---|---|---|
| <a id="t9"></a>#9 — **built** · **in web** | [`POST /auth/forgot-password`](#e9) | **Forgot password.** Emails a reset code. Says whether a code was sent, or how long to wait. | [`user_accounts`](../../models/identity/UserAccount.java), [`one_time_codes`](../../models/identity/OneTimeCode.java) |
| <a id="t10"></a>#10 — **built** · **in web** | [`POST /auth/reset-password`](#e10) | **Choose a new password** with the code. Every device is signed out, then this one is signed in. | [`user_accounts`](../../models/identity/UserAccount.java), [`one_time_codes`](../../models/identity/OneTimeCode.java), [`auth_sessions`](../../models/identity/AuthSession.java) |
| <a id="t11"></a>#11 — **built** · **in web** | [`POST /auth/change-password`](#e11) | **Change password** while signed in. Every **other** device is signed out. | [`user_accounts`](../../models/identity/UserAccount.java), [`auth_sessions`](../../models/identity/AuthSession.java) |

## 4. Staff access · [Build order ↓](#build-order)

A school inviting its people and managing who can use it. The `/schools/current` ones are for a
`SCHOOL_ADMIN`; the `/auth` ones are for the person being invited.

| # | Method and endpoint | What this API is for | Collections it touches |
|---|---|---|---|
| <a id="t12"></a>#12 — **built** · **in web** | [`POST /schools/current/staff/{staffId}/user-account`](#e12) | **Invite a staff member** and choose their roles. A code that works for 7 days goes to their email. Sent again for somebody still invited. | [`staff`](../../models/people/staff/Staff.java), [`roles`](../../models/identity/Role.java), [`user_accounts`](../../models/identity/UserAccount.java), [`school_memberships`](../../models/identity/SchoolMembership.java), [`one_time_codes`](../../models/identity/OneTimeCode.java) |
| <a id="t13"></a>#13 — **built** · **in web** | [`POST /auth/accept-invite`](#e13) | **Accept an invite** with the code. A new person chooses a password; somebody who already has a login uses their own. | [`user_accounts`](../../models/identity/UserAccount.java), [`school_memberships`](../../models/identity/SchoolMembership.java), [`one_time_codes`](../../models/identity/OneTimeCode.java), [`auth_sessions`](../../models/identity/AuthSession.java) |
| <a id="t14"></a>#14 — planned | [`POST /schools/current/memberships/{membershipId}/password-code`](#e14) | **A reset code for somebody with no email**, shown once to the admin to pass on. They use it with [#10](#e10). | [`school_memberships`](../../models/identity/SchoolMembership.java), [`user_accounts`](../../models/identity/UserAccount.java), [`one_time_codes`](../../models/identity/OneTimeCode.java) |
| <a id="t15"></a>#15 — **built** · **in web** | [`GET /schools/current/memberships?status=&roleKey=`](#e15) | **Who can use this school**, with their roles and status. | [`school_memberships`](../../models/identity/SchoolMembership.java), [`user_accounts`](../../models/identity/UserAccount.java) |
| <a id="t16"></a>#16 — **built** | [`POST /schools/current/memberships/{membershipId}/suspend`](#e16)<br>[`POST /schools/current/memberships/{membershipId}/resume`](#e16)<br>[`POST /schools/current/memberships/{membershipId}/end`](#e16) | **Stop, restart or finish** somebody's use of **this** school. Their other schools are not touched. | [`school_memberships`](../../models/identity/SchoolMembership.java), [`auth_sessions`](../../models/identity/AuthSession.java) |
| <a id="t17"></a>#17 — planned | [`POST /auth/switch-school`](#e17) | **Open another of my schools**, or my parent view of the same one. | [`school_memberships`](../../models/identity/SchoolMembership.java), [`auth_sessions`](../../models/identity/AuthSession.java) |

## 5. Platform users · [Build order ↓](#build-order)

| # | Method and endpoint | What this API is for | Collections it touches |
|---|---|---|---|
| <a id="t18"></a>#18 — **built** · **in web** | [`GET /platform/auth/me`](#e18) | **Am I a platform user?** The same check guards every `/platform/**` endpoint. Platform users sign in with [#4](#e4). | [`auth_sessions`](../../models/identity/AuthSession.java), [`user_accounts`](../../models/identity/UserAccount.java) |
| <a id="t19"></a>#19 — **built** · **in web** | [`POST /platform/users`](#e19) | **Make a new platform user.** Only a platform user can. Their password and a code are emailed; they verify with [#2](#e2), then change the password. | [`user_accounts`](../../models/identity/UserAccount.java), [`one_time_codes`](../../models/identity/OneTimeCode.java) |
| <a id="t20"></a>#20 — **built** · **in web** | [`GET /platform/users`](#e20) | **Every platform user**, the oldest first. | [`user_accounts`](../../models/identity/UserAccount.java) |
| <a id="t21"></a>#21 — **built** · **in web** | [`DELETE /platform/users/{userAccountDocsId}`](#e21) | **Stop somebody being a platform user.** Their account stays. Never the last active one. | [`user_accounts`](../../models/identity/UserAccount.java) |
| <a id="t22"></a>#22 — **built** · **in web** | [`POST /platform/users/{userAccountDocsId}/reinvite`](#e22) | **Send the invite again with a new password**, for a platform user who never verified. | [`user_accounts`](../../models/identity/UserAccount.java), [`one_time_codes`](../../models/identity/OneTimeCode.java) |
| <a id="t23"></a>#23 — **built** · **in web** | [`POST /platform/auth/sign-in`](#e23) | **Sign in to the platform.** The platform access key first, then the same login and password as [#4](#e4), then the account must be a platform user. Added 2026-12-25 as an extra door in front of the platform web app. | [`auth_sessions`](../../models/identity/AuthSession.java), [`user_accounts`](../../models/identity/UserAccount.java) |

---

<a id="build-order"></a>
# Build order

| Phase | What it gives you | Endpoints | |
|---|---|---|---|
| **1** | Sign up, prove the email, sign in, sign out. An owner with no school yet | #1–#7 built | done |
| **2** | The owner sets up their school, starts a trial and has full access | #8 built | done |
| **3** | Forgot and change password | #9, #10, #11 built | done |
| **4** | Staff join by invite, and the admin manages access | #12–#17 | #12 built 2026-12-28, #13, #15 and #16 built 2026-12-29 |
| **5** | Every school endpoint needs a sign-in | no new endpoint: the school endpoints check the session and the membership the way [#5](#e5) does, in one place ([`CurrentSchoolResolver`](../../common/current/CurrentSchoolResolver.java)). The development door `/local-user` was deleted on 2026-12-27 | done 2026-12-30 |
| **6** | Platform users, and `/platform/**` guarded | #18 to #22 built (done early, 2026-12-23) | done |

**Why this order.** The guard comes after phases 1 to 4 on purpose. Switching it on first would lock
everybody out of the API tester before there is a way back in.

---

# The rules that outrank everything else

### The account comes before the school

[`UserAccount`](../../models/identity/UserAccount.java) has no `schoolId`. The school is in
[`SchoolMembership`](../../models/identity/SchoolMembership.java), and after sign-up there is none. Email and phone are
**unique across the whole platform**, so sign-in never asks for a school: the email alone finds the
person.

### One person, one login, many schools

A parent with children at two schools, or a teacher who is also a parent, has one password and several
memberships. **One is open at a time.** Sign-in opens the one used most recently and [#17](#e17) switches.

### A school can never take over a login

Its admin changes only their own school's memberships, never the account. Codes go to the person's
email. An admin sees a code only when the account has **no email and no other school**. Otherwise one
school's admin could get into another school.

### Two cookies, and how long they last

Both are `HttpOnly` (scripts on the page cannot read them), `SameSite=Lax`, and `Secure` in production.

| Cookie | What it holds | Lives |
|---|---|---|
| `idtoken` | The signed token every endpoint already reads, made by [`IdTokenCookie`](../../common/current/IdTokenCookie.java): `accountDocsId`, `sessionDocsId`, and once a school is open `membershipDocsId`, `schoolId` and, for staff, `staffDocsId` | **15 minutes**, so a stolen copy stops working soon |
| `refreshtoken` | A long random value. Only its hash is saved. Swapped for a new one on every refresh, and sent only to `/auth/*` | **30 days** |

### Phone numbers

**A phone is always sent in two parts**, `phoneCountryCode` (`+91`) and `phoneNumber` (`9876501234`),
and **stored as one**, `+919876501234`. Responses give the two parts back. The rules live in one place,
[`PhoneNumbers`](../../common/text/PhoneNumbers.java), which every module uses. Decided 2026-12-22.

The sign-in box ([#4](#e4)) is the exception: it takes an email or a phone in one box, where a plain
10-digit number is read as Indian.

### Passwords

Stored with BCrypt, never as text, never logged and never sent back. 8 characters to 72 bytes, and not
the person's own email or phone. **Five wrong ones lock the account for 15 minutes.**

### Codes

6 random digits, one row per purpose, so a password reset cannot wipe out a waiting invite. Only a hash
is saved, made with a secret kept on the server. Sign-up codes last **5 minutes** (changed from 15 on 2026-12-22), reset codes **15 minutes**, invite codes
**7 days**. **Five wrong tries and a code stops working.** A new one replaces the old one, and is
refused within a minute of the last or after five in an hour.

### Never say which part was wrong

`INVALID_CREDENTIALS` covers an unknown email and a wrong password. `CODE_INVALID` covers wrong, used,
expired and out of tries. Sign-up, [#3](#e3) and [#9](#e9) are the exceptions: sign-up has to say that an email is taken,
and #3 and #9 say whether a code was sent or how long to wait (decided 2026-12-23: no answer that
pretends).

### Email in development costs nothing

With `app.mail.enabled=false` the email is written to the server log instead of sent.

---

# Things this module deliberately will not have

- **Codes by SMS.** Every SMS in India costs money. `phoneVerifiedAt` is on the model for when there are paying schools.
- **Full Spring Security.** One small filter and the BCrypt library do what is needed, and fit the resolvers and `ActionGate` that already exist.
- **A `schoolId` on the account.** One login would then be one school only.
- **A shared office login.** Every account is one named person, or "who approved this" has no answer.
- **An admin choosing somebody's password.** They can pass on a code; the person chooses the password.
- **Permissions by role**, such as "may a teacher publish report cards". They come after phase 6, reading the `roles` document that school setup writes.

---

# Debts and open questions

### Settled on 2026-12-17

| Question | Decision |
|---|---|
| How long sign-in lasts | 15 minutes for `idtoken`, 30 days for `refreshtoken` |
| Which plan the trial uses | The one in `app.signup.trial-plan-code`. You make it with `POST /platform/plans/drafts` and publish it. Until it is set, [#8](#e8) answers `409 TRIAL_PLAN_NOT_SET` |
| Is a new school live straight away | Yes |
| Too many wrong passwords | Five, then 15 minutes |
| What sign-up needs | An email. The phone is optional |

### Settled on 2026-12-27: the development sign-in is gone

`POST /local-user` and its `controllers/localuser` package are deleted. It minted an `idtoken` for any
school a caller named, with no password, so the API tester and Postman could act as a school before
sign-in existed. [#4](#e4) is the only door now, in the web app, the API tester and Postman alike. The
signing secret it introduced is renamed `app.auth.jwt-secret`. Where a request used to say "sign in
with the school picker", it now means: sign in as a person who belongs to that school.

### Settled on 2026-12-26: the web app

Every endpoint marked **in web** above is called from a real screen in `web/`. The web app keeps the
sign-in alive with [#7](#e7) about every 14 minutes, retries a call once after a stale cookie, and
sends a person with no school to the school setup screen from [#5](#e5)'s `needsSchoolSetup`.

### Every school endpoint checks the sign-in (phase 5, done 2026-12-30)

Since 2026-12-27 the only thing that issues an `idtoken` is a sign-in: `POST /local-user`, the
development door that gave anybody a token for any school, is deleted. Since 2026-12-30 every school
endpoint also checks, through [`CurrentSchoolResolver`](../../common/current/CurrentSchoolResolver.java),
that the sign-in is still open and that the person's membership in that school is still `ACTIVE`. So a
sign-out, a password change, or a suspend or end from [#16](#e16) is refused on the very next request,
not up to 15 minutes later:

- `401 NOT_SIGNED_IN`: the session is closed, ran out, or is not this person's;
- `403 MEMBERSHIP_NOT_ACTIVE`: the membership is no longer `ACTIVE`, or is not in this school.

It costs two small reads on each school request (the session and the membership). The login itself is
not read: every password change already closes the sessions. **Whoever builds "turn off a login" must
close that login's sessions too**, as #16 does, or the school endpoints will not notice.

**Tests.** 13 cases were run on 2026-12-30 against a copy of the app on a scratch database (dropped
afterwards; the real counts were the same before and after): an owner and a newly accepted teacher read
staff; after a suspend, the teacher's old cookie is refused `401` on staff and on academic years; after a
resume they sign in and read again; their membership turned off while the session stayed open answers
`403 MEMBERSHIP_NOT_ACTIVE`, and `200` again once turned back on; an old cookie after sign-out, and a
second device after a password change, are refused `401`; no cookie is still `400
TENANT_NOT_RESOLVED`; the owner's memberships list, subscription and who-am-I still answer `200`.

### Sign-ups are limited per computer (done 2026-12-30)

One computer may make at most **5 new accounts an hour and 20 a day** through [#1](#e1), so nobody can use
up the day's free emails (about 300) by signing up with hundreds of addresses. More is refused with `429
TOO_MANY_SIGN_UPS`, and the message says how long to wait. The address is kept on the account as
`signUpIpAddress`. Staff who join by invite are not counted.

Behind a proxy every request would seem to come from the proxy, so `config/ForwardedAddressConfig` (since
2027-01-01) makes the app read the real address from the proxy's `X-Forwarded-For` header, and believe it only
from a proxy on a private network address. It is in code rather than a properties file because the properties
files hold secrets and are not in the repository. The two Vite dev servers send that header (`xfwd: true` in their
proxy settings); without it every browser in development would count as one computer.

### The phone is never proved, but it already signs in

Decided 2026-12-22: kept this way for now, and phone verification comes later. The email is proved
with a code at [#2](#e2). The phone is only typed at sign-up, because an SMS costs money and sending to
India needs a DLT registration. Yet [#4](#e4) accepts the phone as a login.

So the phone on an account may not belong to that person. Somebody can sign up with another person's
number, which then signs in to their own account and blocks the real owner's sign-up with
`LOGIN_TAKEN`. It does not open anybody else's account, because the password is still theirs.

**When phone verification is built:** an SMS code sets `phoneVerifiedAt`, and #4 refuses a phone
whose `phoneVerifiedAt` is empty, the same as an unknown login. The unique phone index should then
count only proved phones, so an unproved one cannot block the real owner.

### The unique indexes are not built automatically

They are what stops two accounts sharing an email when two people press the button at the same moment.
Those of `user_accounts` and `one_time_codes` were built in the development database on 2026-12-17, and
those of `auth_sessions` on 2026-12-22. **A
new database needs `app.mongo.sync-indexes=true` once.**

### A second school for one owner

[#8](#e8) refuses an account that already belongs to a school, so for now you make the second one.

### The server settings

| Setting | Development | Production |
|---|---|---|
| `app.mail.enabled` | `false`: codes go to the server log | `true` |
| `app.mail.from` | not needed | such as `no-reply@<your-domain>` |
| `spring.mail.host` `port` `username` `password` | not needed | from the free sending service (Brevo: `smtp-relay.brevo.com`, 587) |
| `app.auth.code-secret` | a built-in one, with a warning | **a long random value**, different from the one below |
| `app.auth.jwt-secret` | a built-in one, with a warning | **a long random value.** The built-in one would let anybody forge a sign-in. The app does not yet refuse to start without it, so do not forget it. Was `app.local-user.jwt-secret` until 2026-12-27 |
| `server.forward-headers-strategy` | `native` (set in `application.properties`, which git ignores) | **`native`**, or `SERVER_FORWARD_HEADERS_STRATEGY=native`. Behind a proxy, without it every request seems to come from the proxy, and the sign-up limit per computer would block everybody at once. |
| `app.signup.trial-plan-code` | `STARTER_PLAN` (in `application-dev.properties`) | the plan new schools try. It has to be published (plans have no versions since 2026-12-27) |
| `app.signup.trial-days` | `30` | `30` |

---

# Appendix — what every API touches, field by field

The same endpoints, with the fields each one reads and writes.

Read **updates** as "changes an existing document", **insert** as "writes a new one", and **reads** as
"looks at it but does not change it". The audit fields (`createdAt`, `updatedAt`, `createdByDocsId`,
`updatedByDocsId`, `version`) are left out, because Spring Data fills them in on every write.

**Only [#1](#e1) describes running code.** The others are the plan, and small details may change when
they are built.

## What each field can hold

### `user_accounts` — [UserAccount](../../models/identity/UserAccount.java)

| Field | Type | What can be in it |
|---|---|---|
| `fullName` | String, required | **Open** — up to 120 characters, trimmed. |
| `normalizedEmail` | String, unique | Trimmed and in lower case. Empty for somebody with only a phone. Used by a finished account → `409 LOGIN_TAKEN`. |
| `normalizedPhone` | String, unique | Always with the country code: `+919876543210`. Not a mobile number → `400 PHONE_NUMBER_INVALID`. At least one of email and phone must be there. |
| `emailVerifiedAt` | Instant, optional | When the code was entered. |
| `phoneVerifiedAt` | Instant, optional | **Nothing writes it.** It waits for SMS. |
| `passwordHash` | String, optional | BCrypt. Empty while `INVITED`. Never on a response. |
| `passwordChangedAt` | Instant, optional | A session that started before this is over. |
| `status` | [UserAccountStatus](../../models/identity/enums/UserAccountStatus.java), required | `PENDING_VERIFICATION` from #1, `INVITED` from #12, then `ACTIVE` from #2 (built) or #13. `SUSPENDED` and `DISABLED` are for the platform, and **no endpoint sets them yet**. |
| `failedLoginCount` `lockedUntil` | Integer, Instant | Wrong passwords in a row, and until when sign-in is refused. Both cleared by a good sign-in. |
| `mustChangePassword` `twoFactorRequired` | Boolean | `false`. **Nothing sets either to `true` yet.** |
| `lastLoginAt` | Instant, optional | Last good sign-in. |
| `preferredLanguage` `timeZone` | enums, optional | **Nothing writes them yet.** |
| `statusChangedByDocsId` `statusChangedAt` `statusReason` | optional | Who turned the account off, when and why. **Nothing writes them yet.** |

### `school_memberships` — [SchoolMembership](../../models/identity/SchoolMembership.java)

| Field | Type | What can be in it |
|---|---|---|
| `userAccountDocsId` | String, required | The login. |
| `personType` | [PersonType](../../models/identity/enums/PersonType.java), required | `STAFF`, `GUARDIAN` or `STUDENT`. **Only `STAFF` has an endpoint in this plan.** |
| `personDocsId` | String, required | Their Staff, Guardian or Student record. One person has at most one login. |
| `roleKeys` | List | Keys of active roles of **this** school. Empty means they can open the school and do nothing. |
| `status` | [MembershipStatus](../../models/identity/enums/MembershipStatus.java), required | `INVITED` (#12) → `ACTIVE` (#13) → `SUSPENDED` or `ENDED` (#16). #8 starts at `ACTIVE`. |
| `accountOwner` | Boolean, required | `true` only for the person who set up the school ([#8](#e8)), its account holder. Default `false`. See the rule below. |
| `joinedAt` `lastUsedAt` | Instant, optional | When they joined, and when they last opened this school. |
| `statusChangedByDocsId` `statusChangedAt` `statusReason` | optional | Who changed it, when and why. |

### `one_time_codes` — [OneTimeCode](../../models/identity/OneTimeCode.java)

| Field | Type | What can be in it |
|---|---|---|
| `userAccountDocsId` | String, required | Whose code it is. |
| `purpose` | [OneTimeCodePurpose](../../models/identity/enums/OneTimeCodePurpose.java), required | `VERIFY_EMAIL`, `RESET_PASSWORD` or `INVITE`. A code for one is refused for another. |
| `schoolMembershipDocsId` | String, optional | Only for `INVITE`. |
| `codeHash` | String, required | HMAC-SHA256 with the server's secret. The code itself is never saved. |
| `expiresAt` | Instant, required | 5 minutes for a sign-up code, 15 for a reset code, 7 days for an invite. The code stops working at this time. **MongoDB deletes the row one hour later** (a TTL index), so the "five codes an hour" count is kept until it ends. |
| `wrongTries` | Integer, required | 0 to 5. At five the code stops working. |
| `lastRequestedAt` `requestCount` `requestCountStartedAt` | required | What the "one a minute, five an hour" limit reads. |

### `auth_sessions` — [AuthSession](../../models/identity/AuthSession.java)

| Field | Type | What can be in it |
|---|---|---|
| `userAccountDocsId` | String, required | Who is signed in. |
| `schoolId` `schoolMembershipDocsId` | String, optional | What is open. Both empty before school setup. |
| `refreshTokenHash` | String, required, unique | Only the hash. Changes on every refresh. |
| `deviceName` `userAgent` `ipAddress` | String, optional | Where the sign-in came from. |
| `authenticatedAt` `lastSeenAt` `expiresAt` | Instant, required | When it began, was last used, and ends. |
| `active` `endedAt` | Boolean, Instant | Open or closed, and since when. |
| `endReason` | [SessionEndReason](../../models/identity/enums/SessionEndReason.java), optional | `SIGNED_OUT`, `EXPIRED`, `ENDED_BY_ADMIN`, `PASSWORD_CHANGED` or `ACCOUNT_CLOSED`. |
| `endedByDocsId` | String, optional | Who closed it, when it was not the person. |

## Every refusal

| Status | Code | When |
|---|---|---|
| 400 | `VALIDATION_FAILED` | A needed field is missing, or is the wrong shape. `fieldErrors` names each one. |
| 400 | `PHONE_COUNTRY_CODE_REQUIRED` | A phone number was sent without `phoneCountryCode`. |
| 400 | `PHONE_COUNTRY_CODE_INVALID` | `phoneCountryCode` is not a dial code, such as `+91`. |
| 400 | `PHONE_NUMBER_INVALID` | Not digits only, or for `+91` not 10 digits starting 6 to 9. Sign-in: no @, and not a phone. |
| 400 | `PASSWORD_TOO_WEAK` | Under 8 characters, or the same as the email or phone. |
| 400 | `PASSWORD_TOO_LONG` | Over 72 bytes, which is all BCrypt reads. |
| 400 | `CODE_INVALID` | Wrong, used, expired, made for something else, or out of tries. At [#13](#e13) also an unknown login, or an invite the school withdrew. |
| 401 | `INVALID_CREDENTIALS` | Unknown email or phone, or wrong password. |
| 401 | `NOT_SIGNED_IN` | No sign-in where one is needed, or it has ended. |
| 401 | `ID_TOKEN_MALFORMED` `ID_TOKEN_INVALID` `ID_TOKEN_EXPIRED` | The `idtoken` cookie is broken, was edited, or is older than 15 minutes. It was `400` until 2026-12-30. |
| 401 | `SESSION_ENDED` | [#7](#e7) with a session that was signed out, expired or replaced. |
| 403 | `EMAIL_NOT_VERIFIED` | The right password, but the sign-up code was never entered. |
| 403 | `ACCOUNT_NOT_ACTIVE` | The account is `SUSPENDED` or `DISABLED`. |
| 403 | `MEMBERSHIP_NOT_ACTIVE` | Any school endpoint, when the membership the sign-in opened is no longer `ACTIVE` (phase 5). [#17](#e17) to a school where they are not `ACTIVE`. |
| 403 | `NOT_ALLOWED` | [#12](#e12) and [#14](#e14) to [#16](#e16) by somebody without `SCHOOL_ADMIN`. |
| 400 | `ROLE_NOT_FOUND` | [#12](#e12) with a role key that is not an active role of the school. |
| 400 | `STAFF_HAS_NO_EMAIL_OR_PHONE` | [#12](#e12) for a staff record with neither. |
| 400 | `STAFF_PHONE_INVALID` | [#12](#e12) for a staff record whose phone is not a mobile number and which has no email. |
| 404 | `STAFF_NOT_FOUND` | [#12](#e12) with a staff id that is not in this school. |
| 409 | `LOGIN_TAKEN` | Sign-up with an email or phone a finished account has. |
| 409 | `CONCURRENT_MODIFICATION` | Two changes at the same moment. Try again. |
| 409 | `ACCOUNT_LOCKED` | Five wrong passwords. The message says when it opens again. |
| 409 | `SCHOOL_ALREADY_SET_UP` | [#8](#e8) by an account that already belongs to a school. |
| 409 | `SUBDOMAIN_TAKEN` | [#8](#e8) with a subdomain another school has. |
| 409 | `TRIAL_PLAN_NOT_SET` | [#8](#e8) while the server has no trial plan. |
| 409 | `ALREADY_HAS_LOGIN` | [#12](#e12) for somebody who already joined here (`ACTIVE` or `SUSPENDED`). Somebody `ENDED` is invited back. |
| 409 | `EMAIL_AND_PHONE_ON_TWO_LOGINS` | [#12](#e12): the staff record's email and phone belong to two different logins. |
| 409 | `LOGIN_USED_BY_OTHER_STAFF` | [#12](#e12): that login is already another staff member of this school. |
| 409 | `LOGIN_NOT_ACTIVE` | [#12](#e12): their login was turned off by the platform. |
| 409 | `NO_WAY_TO_SEND_CODE` | [#12](#e12): no email, and the login is used by another school, so the code cannot be shown. |
| 409 | `CODE_GOES_TO_EMAIL` | [#14](#e14) for somebody who has an email. |
| 409 | `BELONGS_TO_ANOTHER_SCHOOL` | [#14](#e14) for somebody with another school. |
| 409 | `OWN_ACCESS` | [#16](#e16): suspending or ending your own access. (There is no separate last-admin refusal: the caller is an active admin and cannot remove themself, so one always remains.) |
| 409 | `STATUS_CHANGE_NOT_ALLOWED` | [#16](#e16): a move that makes no sense from the current status, such as resuming somebody ended. |
| 400 | `REASON_REQUIRED` | [#16](#e16): suspend or end with no reason. |
| 404 | `MEMBERSHIP_NOT_FOUND` | [#16](#e16) with an id that is not a membership of this school. |
| 409 | `ACCOUNT_OWNER_PROTECTED` | [#16](#e16), a role change or a staff delete on the school's account owner. |
| 429 | `TOO_MANY_SIGN_UPS` | [#1](#e1): this computer made 5 new accounts in the last hour, or 20 today. The message says how long to wait. |
| 429 | `CODE_REQUESTED_TOO_OFTEN` | [#1](#e1), [#3](#e3), [#12](#e12) sent again: a new code within a minute of the last, or a sixth in an hour. The message says how long to wait. |
| 400 | `PURPOSE_NOT_ALLOWED` | [#3](#e3) asked for an `INVITE` code. |

## Sign up and sign in  ·  #1–#7

<a id="e1"></a>
**[#1](#t1) · `POST /auth/sign-up`** — built · in web

- [`user_accounts`](../../models/identity/UserAccount.java) — *reads*: `normalizedEmail`, `normalizedPhone`, `status` — is the email or phone already used, and by a finished account or an unfinished one
- [`one_time_codes`](../../models/identity/OneTimeCode.java) — *reads*: `lastRequestedAt`, `requestCount`, `requestCountStartedAt` — only when the email has an unfinished account
- [`user_accounts`](../../models/identity/UserAccount.java) — *updates*: `normalizedPhone` = empty, on **another** unfinished account that was holding the same phone
- [`user_accounts`](../../models/identity/UserAccount.java) — *insert or updates*: `fullName`, `normalizedEmail`, `normalizedPhone`, `passwordHash`, `passwordChangedAt`, `status` = `PENDING_VERIFICATION`
- [`one_time_codes`](../../models/identity/OneTimeCode.java) — *insert or updates*: `userAccountDocsId`, `purpose` = `VERIFY_EMAIL`, `codeHash`, `expiresAt`, `wrongTries` = 0, `lastRequestedAt`, `requestCount`, `requestCountStartedAt`

### Request and response

<table>
<tr><th align="left">Request body</th><th align="left">Response body</th></tr>
<tr valign="top">
<td><pre>
{
  "fullName": "Sunita Rao",            // REQUIRED, max 120
  "emailAddress": "sunita@gmail.com",  // REQUIRED, max 254
  "password": "Blue-Mango-42",         // REQUIRED, 8 to 72

  "phoneCountryCode": "+91",           // with a phone
  "phoneNumber": "98765 43210"         // optional, max 30
}
</pre></td>
<td><pre>
201 Created

{
  "userAccountDocsId": "6b23c24fc583b4b9a6ef3c6b",
  "status": "PENDING_VERIFICATION",
  "codeEmailed": true,
  "nextStep": "We sent a 6-digit code to sunita@gmail.com. It works for 5 minutes."
}

400 VALIDATION_FAILED        — a field is missing
400 PHONE_COUNTRY_CODE_REQUIRED — a phone with no
                                  phoneCountryCode
400 PHONE_COUNTRY_CODE_INVALID  — not a dial code
400 PHONE_NUMBER_INVALID     — not a mobile number
400 PASSWORD_TOO_WEAK        — under 8, or it is the
                               email or phone
400 PASSWORD_TOO_LONG        — over 72 bytes
409 LOGIN_TAKEN              — a finished account has
                               that email or phone
409 CONCURRENT_MODIFICATION  — sent twice at the same
                               moment; one worked
429 CODE_REQUESTED_TOO_OFTEN — within a minute, or a
                               sixth in an hour
429 TOO_MANY_SIGN_UPS        — this computer made 5 new
                               accounts this hour, or 20
                               today
</pre></td>
</tr>
</table>

**Every field on the request**

| Field | Required | What it accepts, and what its absence means |
|---|---|---|
| `fullName` | **yes** | Max 120. The person's own name, not the school's. |
| `emailAddress` | **yes** | Saved trimmed and in lower case, so `Sunita@Gmail.com` and `sunita@gmail.com` are one login. The code goes here. |
| `password` | **yes** | At least 8 characters, at most 72 bytes, and not the email or phone. Only its BCrypt hash is saved. It is never logged and never sent back. |
| `phoneCountryCode` | with a phone | The dial code, such as `+91` or `+44`. Required whenever `phoneNumber` is sent. |
| `phoneNumber` | no | Digits only, without the country code; spaces and a leading 0 are fine. `+91` and `98765 43210` are saved as one value, `+919876543210`. Left out means they sign in by email only. |

**Signing up again before entering the code is allowed.** It changes the unfinished account: new name,
phone and password, and a new code. The id stays the same. Nobody has proved the email is theirs yet,
so refusing would let anybody block somebody else's email by typing it first.

**An unfinished account does not keep its phone.** Somebody who mistyped their email can start again
with the same number.

**`codeEmailed` is `false` in two cases**, and `nextStep` says which: the mail server could not be
reached, or email is switched off and the code is in the server log. The account is saved either way.

**No `Location` header.** There is no address that reads an account by its id, only [#5](#e5).

**At most 5 new accounts an hour, and 20 a day, from one computer** (since 2026-12-30). More is `429
TOO_MANY_SIGN_UPS` with how long to wait, rounded up. Signing up again with the same email makes no new
account, so it is not counted; the limit on codes for one email covers it. See [Sign-ups are limited per
computer](#sign-ups-are-limited-per-computer-done-2026-12-30). Tested on 2026-12-30 on a scratch copy:
five from one computer worked and the sixth was refused, another computer still worked, and twenty
spread over the day were refused with "try again in 3 hour(s)".

**Tests.** 20 cases were run against the running app on 2026-12-17, including five sign-ups with one
email at the same moment (one account was made). Email was sent to a test mail server on the same
machine, not yet through the real sending service. There are no automated tests.

<a id="e2"></a>
**[#2](#t2) · `POST /auth/verify-email`** — built · in web

- [`user_accounts`](../../models/identity/UserAccount.java) — *reads*: `normalizedEmail`, `status`, `passwordHash`
- [`one_time_codes`](../../models/identity/OneTimeCode.java) — *reads*: `codeHash`, `expiresAt`, `wrongTries`
- [`one_time_codes`](../../models/identity/OneTimeCode.java) — *updates*: `wrongTries` + 1 on a wrong code **or a wrong password**. *Deleted* on the right one, so it works once
- [`user_accounts`](../../models/identity/UserAccount.java) — *updates*: `status` = `ACTIVE`, `emailVerifiedAt`, `lastLoginAt`, `failedLoginCount` = 0, `lockedUntil` = empty
- [`auth_sessions`](../../models/identity/AuthSession.java) — *insert*: `userAccountDocsId`, `refreshTokenHash`, `userAgent`, `ipAddress`, `authenticatedAt`, `lastSeenAt`, `expiresAt` (30 days). No `schoolId`

### Request and response

<table>
<tr><th align="left">Request body</th><th align="left">Response body</th></tr>
<tr valign="top">
<td><pre>
{
  "emailAddress": "sunita@gmail.com",  // REQUIRED
  "code": "482913",                    // REQUIRED, 6 digits
  "password": "Blue-Mango-42"          // REQUIRED
}
</pre></td>
<td><pre>
200 OK — the same body as #5
Sets the idtoken and refreshtoken cookies.

{
  "userAccountDocsId": "6b23c24fc583b4b9a6ef3c6b",
  "fullName": "Sunita Rao",
  "emailAddress": "sunita@gmail.com",
  "phoneCountryCode": "+91",
  "phoneNumber": "9876543210",
  "status": "ACTIVE",
  "current": null,
  "memberships": [],
  "needsSchoolSetup": true,
  "mustChangePassword": false
}

400 CODE_INVALID            — anything wrong: see
                              below
400 VALIDATION_FAILED       — a field is missing
409 CONCURRENT_MODIFICATION — the right code sent
                              twice at the same
                              moment; one worked
</pre></td>
</tr>
</table>

**Every field on the request**

| Field | Required | What it accepts, and what its absence means |
|---|---|---|
| `emailAddress` | **yes** | The one used at sign-up. |
| `code` | **yes** | Text, not a number, so `048213` keeps its zero. |
| `password` | **yes** | The password chosen at sign-up. See below. |

**It asks for the password as well as the code.** Without it, somebody could sign up with your email and
their own password, and you would open the account for them by entering the code. This changed on
2026-12-17; the first plan asked for the code only.

**One refusal for everything wrong: `CODE_INVALID`.** An unknown email, an account that is not waiting
for a code, a wrong code, a wrong password, a used code, one older than 5 minutes, or one tried five
times. Saying which would help somebody guessing. Each wrong code **or wrong password** counts as a
try.

**A wrong try is saved even though the request is refused.** The method is
`@Transactional(noRollbackFor = ApiException.class)`. A plain `@Transactional` would undo the save when
it refuses, and a code could then be guessed for ever.

**The cookies** are set by the controller:

| Cookie | Holds | Lives | Path |
|---|---|---|---|
| `idtoken` | `accountDocsId`, `sessionDocsId`. **No `schoolId`**, so `/schools/**` answers `400 TENANT_NOT_RESOLVED` | 15 minutes | `/` |
| `refreshtoken` | 32 random bytes. Only its SHA-256 hash is saved, on the session | 30 days | `/auth` |

Both are `HttpOnly` and `SameSite=Lax`, and `Secure` when the request came over HTTPS.

**In the API tester this replaces the `idtoken` that the school picker made.** The School screens then
answer `TENANT_NOT_RESOLVED` until a school is picked again.

**`needsSchoolSetup` is always `true` here.** Only an owner reaches this endpoint, and an owner has no
school yet; invited staff accept their invite with [#13](#e13).

**Tests.** 10 cases were run against the running app on 2026-12-22, including the right code sent twice
at the same moment (one session was made) and checking that the cookie's refresh token matches the
saved hash. There are no automated tests.

<a id="e3"></a>
**[#3](#t3) · `POST /auth/resend-code`** — built · in web

- [`user_accounts`](../../models/identity/UserAccount.java) — *reads*: `normalizedEmail`, `status`
- [`one_time_codes`](../../models/identity/OneTimeCode.java) — *reads*: `lastRequestedAt`, `requestCount`, `requestCountStartedAt`
- [`one_time_codes`](../../models/identity/OneTimeCode.java) — *insert or updates*: new `codeHash` and `expiresAt`, `wrongTries` = 0, and the count

### Request and response

<table>
<tr><th align="left">Request body</th><th align="left">Response body</th></tr>
<tr valign="top">
<td><pre>
{
  "emailAddress": "sunita@gmail.com",  // REQUIRED
  "purpose": "VERIFY_EMAIL"            // REQUIRED
}
</pre></td>
<td><pre>
200 OK

{
  "codeSent": true,
  "nextStep": "We sent a new 6-digit code to
               sunita@gmail.com. It works for 5 minutes. ..."
}

codeSent false — nothing to send, and why

429 CODE_REQUESTED_TOO_OFTEN — "try again in
                               58 second(s)"
400 VALIDATION_FAILED   — no email or purpose
400 PURPOSE_NOT_ALLOWED — INVITE
</pre></td>
</tr>
</table>

**Every field on the request**

| Field | Required | What it accepts, and what its absence means |
|---|---|---|
| `emailAddress` | **yes** | Where the code goes. |
| `purpose` | **yes** | `VERIFY_EMAIL` or `RESET_PASSWORD`. `INVITE` is refused: an invite is sent again by the school, with [#12](#e12). |

**The old code stops working** as soon as a new one is made.

**Settled 2026-12-23: the answer says what really happened.** `codeSent: true` with the email and how
long the code works; `codeSent: false` with why nothing was sent; or `429 CODE_REQUESTED_TOO_OFTEN`
saying how many seconds (or minutes, after five in an hour) to wait. This does show whether an email
has an account, as sign-up already does; the limits below stop anybody using it to fill an inbox.

**Who gets a code.** `VERIFY_EMAIL` only while the account is `PENDING_VERIFICATION` (5 minutes);
`RESET_PASSWORD` only for an `ACTIVE` account (15 minutes). The limits are sign-up's: one a minute,
five an hour, counted on the code row.

**A row the database already deleted is made again.** The TTL removes a code row an hour after it runs
out, so somebody who comes back the next day still gets a code.

**`RESET_PASSWORD`** codes are used by [#10](#e10).

**Tests.** 12 cases were run against the running app on 2026-12-23: too soon (no email), after a minute
(the old code refused, the new one works), unknown email, `INVITE`, a sixth in the hour, a deleted row,
an active account asking for `VERIFY_EMAIL`, a reset code and a reset code again at once. There are no automated tests.

<a id="e4"></a>
**[#4](#t4) · `POST /auth/sign-in`** — built · in web

- [`user_accounts`](../../models/identity/UserAccount.java) — *reads*: `normalizedEmail` or `normalizedPhone`, `passwordHash`, `status`, `lockedUntil`
- [`user_accounts`](../../models/identity/UserAccount.java) — *updates*: `failedLoginCount` + 1 on a wrong password, and `lockedUntil` on the fifth. On the right one, the count goes back to 0 and `lastLoginAt` is set
- [`school_memberships`](../../models/identity/SchoolMembership.java) — *reads*: every row of this account; *updates*: `lastUsedAt` on the one that is opened
- [`auth_sessions`](../../models/identity/AuthSession.java) — *insert*: `userAccountDocsId`, `schoolId`, `schoolMembershipDocsId`, `refreshTokenHash`, `userAgent`, `ipAddress`, `authenticatedAt`, `lastSeenAt`, `expiresAt`

### Request and response

<table>
<tr><th align="left">Request body</th><th align="left">Response body</th></tr>
<tr valign="top">
<td><pre>
{
  "login": "sunita@gmail.com",   // REQUIRED, email or phone
  "password": "Blue-Mango-42"    // REQUIRED
}
</pre></td>
<td><pre>
200 OK — the same body as #5
Sets the idtoken and refreshtoken cookies.

400 VALIDATION_FAILED   — no login or password
400 PHONE_NUMBER_INVALID — no @, and not a phone
401 INVALID_CREDENTIALS — unknown login, or wrong
                          password
403 EMAIL_NOT_VERIFIED  — the code was never entered
403 ACCOUNT_NOT_ACTIVE  — SUSPENDED or DISABLED
409 ACCOUNT_LOCKED      — five wrong passwords
</pre></td>
</tr>
</table>

**Every field on the request**

| Field | Required | What it accepts, and what its absence means |
|---|---|---|
| `login` | **yes** | One box for both. `98765 43210` and `+919876543210` find the same account. |
| `password` | **yes** | Compared with the BCrypt hash. |

**One message for an unknown email and a wrong password**, so nobody can test which emails exist here.
`EMAIL_NOT_VERIFIED` and `ACCOUNT_NOT_ACTIVE` are said only after the right password.

**The lock is checked before the password**, or it would not stop anybody guessing. On the fifth wrong
password `lockedUntil` is set to 15 minutes ahead and the count goes back to 0, so after the lock there
are five more tries. A wrong password on an account that is turned off or not verified still counts.

**An unknown login takes as long as a wrong password.** The password is checked against a made-up
hash, so the time taken does not tell anybody which logins exist.

**Which school opens.** The `ACTIVE` membership with the newest `lastUsedAt`; one never used comes
last. Its `lastUsedAt` becomes now. With no `ACTIVE` membership the person is still signed in, with
`current` empty.

**The idtoken carries the school.** With a school open it holds `schoolId`, and `staffDocsId` for
staff, beside `accountDocsId` and `sessionDocsId`. That is what the School endpoints already read, so
they work straight after signing in, with no school picker.

**`deviceName` is not asked for yet.** The browser's own name is kept in `userAgent`.

**noRollbackFor.** Like #2, the method runs with `@Transactional(noRollbackFor = ApiException.class)`,
so a refused sign-in still saves the wrong-password count.

**Not checked yet: the school's own status.** A `SUSPENDED` school still opens. The school endpoints
that change things refuse it through their live-or-paying gates.

**Tests.** 21 cases were run against the running app on 2026-12-22, including the lock, sign-in by
phone, three schools with one `ENDED`, and a School endpoint called with the new cookie. There are no
automated tests.

<a id="e5"></a>
**[#5](#t5) · `GET /auth/me`** — built · in web

- [`auth_sessions`](../../models/identity/AuthSession.java) — *reads*: `userAccountDocsId`, `active`, `expiresAt`, `authenticatedAt`, `schoolMembershipDocsId` — the session named in the cookie must still be open
- [`user_accounts`](../../models/identity/UserAccount.java) — *reads*: `fullName`, `normalizedEmail`, `normalizedPhone`, `status`, `mustChangePassword`, `passwordChangedAt`
- [`school_memberships`](../../models/identity/SchoolMembership.java) — *reads*: every row of this account
- [`schools`](../../models/core/School.java) — *reads*: `schoolName`, `subdomain` of each of those schools

### Request and response

<table>
<tr><th align="left">Request body</th><th align="left">Response body</th></tr>
<tr valign="top">
<td><pre>
Cookie:  idtoken=…

No body — GET.
</pre></td>
<td><pre>
200 OK

{
  "userAccountDocsId": "6b23c24fc583b4b9a6ef3c6b",
  "fullName": "Sunita Rao",
  "emailAddress": "sunita@gmail.com",
  "phoneCountryCode": "+91",
  "phoneNumber": "9876543210",
  "status": "ACTIVE",
  "current": null,
  "memberships": [],
  "needsSchoolSetup": true,
  "mustChangePassword": false
}

With a school, "current" is the open one, and
"memberships" lists all of them, each like this:

{
  "schoolMembershipDocsId": "67b11223dc3f7d0099887766",
  "schoolId": "6a9e598382db56ca8afb6086",
  "schoolName": "Green Valley School",
  "subdomain": "green-valley",
  "personType": "STAFF",
  "personDocsId": "67aa15d9dc3f7d0044444444",
  "roleKeys": ["SCHOOL_ADMIN"],
  "status": "ACTIVE"
}

401 NOT_SIGNED_IN      — no sign-in, or it has
                         ended
401 ID_TOKEN_INVALID   — the cookie was edited
401 ID_TOKEN_EXPIRED   — older than 15 minutes
403 ACCOUNT_NOT_ACTIVE — the login was turned off
</pre></td>
</tr>
</table>

**No request fields.** The two answers that decide what the app shows:

| Field | What it answers |
|---|---|
| `needsSchoolSetup` | `true` when they belong to no school at all. The app shows the setup form ([#8](#e8)). |
| `current` | The school that is open now, or `null`. |
| `mustChangePassword` | `true` means ask for a new password ([#11](#e11)) before anything else. |

**The cookie is not trusted on its own.** The session it names is read, and must belong to the same
account, be `active`, not be past `expiresAt`, and have started after the last password change.
Otherwise `401 NOT_SIGNED_IN`, at once rather than when the cookie runs out.

**An edited, broken or expired cookie answers `401`** (since 2026-12-30; it was `400`). That comes from
[`IdTokenCookie`](../../common/current/IdTokenCookie.java), which every school endpoint shares. 401 means
"sign in again", so the app refreshes the sign-in ([#7](#e7)) and tries once more.

**`needsSchoolSetup` is `true` when the list is empty.** A membership that has `ENDED` still counts as a
school, the same rule [#8](#e8) uses.

**Nothing is written.** `lastSeenAt` on the session is not updated here.

**Tests.** 11 cases were run against the running app on 2026-12-22, including a membership with a school
open, someone else's session id, and a password changed after signing in. There are no automated tests.

<a id="e6"></a>
**[#6](#t6) · `POST /auth/sign-out`** — built · in web

- [`auth_sessions`](../../models/identity/AuthSession.java) — *reads*: the one whose `refreshTokenHash` matches the cookie
- [`auth_sessions`](../../models/identity/AuthSession.java) — *updates*: `active` = false, `endedAt`, `endReason` = `SIGNED_OUT`

### Request and response

<table>
<tr><th align="left">Request body</th><th align="left">Response body</th></tr>
<tr valign="top">
<td><pre>
Cookie:  refreshtoken=…

No body — POST with nothing.
</pre></td>
<td><pre>
204 No Content
Clears the idtoken and refreshtoken cookies.
</pre></td>
</tr>
</table>

**No request fields.** Signing out twice is not an error: the cookies are cleared again.

**The session is found from the `refreshtoken` cookie**, hashed the same way it was saved. The
`idtoken` is not read: it runs out after 15 minutes, and signing out must still work after that.

**Never refused.** No cookie, an unknown token, or a session already ended all answer `204` and clear
both cookies, and nothing is written. A session already ended keeps its first `endedAt`.

**Ended at once everywhere it matters.** [#5](#e5) checks the session, so it refuses this device's
`idtoken` straight away. The browser's own copy is cleared. Since phase 5 (2026-12-30) the school
endpoints check the session too, so a copied `idtoken` is refused there as well.

**Tests.** 7 cases were run against the running app on 2026-12-22, with two devices signed in to one
account: only the one signed out ended. There are no automated tests.

<a id="e7"></a>
**[#7](#t7) · `POST /auth/refresh`** — built · in web

- [`auth_sessions`](../../models/identity/AuthSession.java) — *reads*: `refreshTokenHash`, `active`, `expiresAt`, `authenticatedAt`
- [`user_accounts`](../../models/identity/UserAccount.java) — *reads*: `status`, `passwordChangedAt` — a session older than the last password change is refused
- [`school_memberships`](../../models/identity/SchoolMembership.java) — *reads*: `status` — is the open school still allowed
- [`auth_sessions`](../../models/identity/AuthSession.java) — *updates*: `refreshTokenHash`, `lastSeenAt`, `expiresAt` = 30 days from now; `schoolId` and `schoolMembershipDocsId` cleared when that membership is no longer `ACTIVE`

### Request and response

<table>
<tr><th align="left">Request body</th><th align="left">Response body</th></tr>
<tr valign="top">
<td><pre>
Cookie:  refreshtoken=…

No body — POST with nothing.
</pre></td>
<td><pre>
200 OK
Sets the idtoken and refreshtoken cookies.

{
  "idTokenExpiresAt": "2026-12-23T06:50:47Z",
  "signInExpiresAt": "2027-01-22T06:35:47Z"
}

401 SESSION_ENDED      — no cookie, signed out, ran
                         out, replaced, or the
                         password changed
403 ACCOUNT_NOT_ACTIVE — the login was turned off
</pre></td>
</tr>
</table>

**No request fields.** This is the moment a suspension or a new password reaches a device that is already signed in.

**The refresh token is swapped on every call.** The old one finds no session afterwards, so a copied
token stops working the next time the real device refreshes.

**The sign-in slides.** `expiresAt` becomes 30 days from now on every refresh, so somebody who opens the
app at least once a month is never asked to sign in again. 30 days without it and they are.

**The open school is checked.** If that membership is no longer `ACTIVE`, the school is taken off the
session and the new `idtoken` carries no `schoolId`: they stay signed in, with no school open.

**A refusal writes nothing and clears no cookie.** Two tabs refresh at once with the same token: one
gets `200`, the other `401`. The browser already holds the winner's new cookies, so clearing them on
the `401` would sign out somebody who is fine. The app should retry once before showing "sign in again".

**The answer is small**, `idTokenExpiresAt` and `signInExpiresAt`, not "who am I": it runs every 15
minutes and the app already knows who it is.

**Not yet: catching a stolen token.** An old refresh token is simply refused. Ending the whole session
when an old one comes back (a sign of theft) needs the previous hash kept, and would also catch the
two-tabs case above, so it is left for later.

**Tests.** 12 cases were run against the running app on 2026-12-23: the swap, the old token again, two
tabs at once, ran out, turned off, password changed, a school open, its membership suspended, and
after sign-out. There are no automated tests.

## Set up the school  ·  #8

<a id="e8"></a>
**[#8](#t8) · `POST /auth/school-setup`** — built · in web

- [`school_memberships`](../../models/identity/SchoolMembership.java) — *reads*: does this account already belong to a school
- [`schools`](../../models/core/School.java) — *reads*: `subdomain` — is it free; *insert*: the school, then `status` = `ACTIVE` and `activatedAt`
- [`number_sequences`](../../models/institution/NumberSequence.java), [`roles`](../../models/identity/Role.java) — *insert*: what [core #2](../core/README.md#e2) makes
- [`plan_definitions`](../../models/plans/PlanDefinition.java) — *reads*: the plan named in `app.signup.trial-plan-code`
- [`school_subscriptions`](../../models/plans/SchoolSubscription.java) — *insert*: a trial of `app.signup.trial-days`
- [`staff`](../../models/people/staff/Staff.java) — *insert*: the owner, from the account's `fullName`, email and phone, and the `you` part
- [`school_memberships`](../../models/identity/SchoolMembership.java) — *insert*: `personType` = `STAFF`, `personDocsId`, `roleKeys` = `["SCHOOL_ADMIN"]`, `status` = `ACTIVE`, `joinedAt`, `lastUsedAt`
- [`auth_sessions`](../../models/identity/AuthSession.java) — *updates*: `schoolId`, `schoolMembershipDocsId`

### Request and response

<table>
<tr><th align="left">Request body</th><th align="left">Response body</th></tr>
<tr valign="top">
<td><pre>
{
  "school": {
    "schoolName": "Green Valley School",  // REQUIRED, max 200
    "subdomain": "green-valley",          // REQUIRED, max 63
    "defaultLocale": "en-IN",             // REQUIRED
    "defaultTimeZone": "Asia/Kolkata",    // REQUIRED
    "countryCode": "IN",                  // REQUIRED

    "addressLine": "12 Mill Road",        // optional
    "city": "Pune",                       // optional
    "stateOrProvince": "Maharashtra",     // optional
    "postalCode": "411001"                // optional
  },
  "you": {
    "dateOfBirth": "1980-04-12",          // REQUIRED
    "gender": "FEMALE",                   // REQUIRED
    "phoneCountryCode": "+91",            // with you.phoneNumber
    "phoneNumber": "98765 43210",         // if the account has none
    "emailAddress": "sunita@gmail.com"    // if the account has none
  }
}
</pre></td>
<td><pre>
200 OK — the same body as #5, with the school
filled in and "needsSchoolSetup": false
A new idtoken that carries the schoolId.

409 SCHOOL_ALREADY_SET_UP — they already belong to a
                            school
409 SUBDOMAIN_TAKEN       — another school has it
409 TRIAL_PLAN_NOT_SET    — no trial plan in the
                            server settings
400 STAFF_PHONE_REQUIRED  — no phone at sign-up or here
400 STAFF_EMAIL_REQUIRED  — the account has no email,
                            and none here
401 NOT_SIGNED_IN
</pre></td>
</tr>
</table>

**Every field on the request**

| Field | Required | What it accepts, and what its absence means |
|---|---|---|
| `school` | **yes** | The same fields and rules as [core #1](../core/README.md#e1), without `accountHolderName`, `phoneNumber` and `emailAddress`: those come from the account. |
| `you.dateOfBirth`, `you.gender` | **yes** | A Staff record needs both, and sign-up did not ask. |
| `you.phoneCountryCode`, `you.phoneNumber` | only if the account has none | A Staff record needs a phone. Ignored when the account has one. |
| `you.emailAddress` | only if the account has none | Ignored when the account has one, and every account has one today: sign-up requires it. For phone-only accounts later. |

**All or nothing.** If one part fails, no school is left half made.

**The school is live straight away**, so the owner can work at once. Nobody approves it first.

**The owner is the school's account owner.** Their membership **and their Staff record** both get
`accountOwner` = `true`, and only #8 ever sets them. The staff endpoints can check the Staff record
without reading memberships. Handing the school to a new owner must change both, in one transaction. `personType` stays `STAFF`, because it says which collection `personDocsId` is in. From
now on, every endpoint that would remove the owner refuses with `409 ACCOUNT_OWNER_PROTECTED`:
suspending or ending their membership ([#16](#e16)), taking away `SCHOOL_ADMIN`, and deleting or
ending their Staff record. None of those endpoints exists yet, so the rule is written here for when
they are built. Handing the school to a new owner is a separate, later endpoint.

**No `PLATFORM_ADMIN` membership.** A platform user is in no school; they are a normal login with
`platformUser` = true ([#18](#e18)).

**It reuses the platform's own steps**, so a school set up here is the same as one an operator makes:
`SchoolPlatformService.createNewSchool` (core #1, with `accountHolderName` = the account's `fullName`),
then `completeProvisioning` (core #2), then `PlatformSubscriptionService.createSubscription` (plans #13).
The subscription is what makes the school `ACTIVE`, because setup is complete by then.

**The trial** is that plan, which must be published, `CUSTOM` cycle for `app.signup.trial-days`,
price 0, `autoRenew` false, status `TRIAL`.

**The Staff record is written here, not by the staff endpoint**, because that endpoint reads the school
from the cookie, and there is none yet. Its employee number comes from the same sequence with the same
`EMP/{YYYY}/{MM}/` shape.

**The owner's details come from their account**, because the person setting up the school is its
account holder. The school's `accountHolderName`, `phoneNumber` and `emailAddress`, and the Staff
record's `fullName`, `phoneNumber` and `emailAddress`, are the account's `fullName`, phone and email.
`you.phoneNumber` and `you.emailAddress` are used only when the account has none.

**The idtoken is replaced, the refresh token is not.** The session gets `schoolId` and
`schoolMembershipDocsId`; the new idtoken carries `schoolId` and `staffDocsId`.

**Two setups at the same moment**: both save the same session, so one fails on its version with
`409 CONCURRENT_MODIFICATION`, and its school, roles, sequences, trial and staff are all undone. Tested.

**Tests.** 11 cases were run against the running app on 2026-12-22, including the race above and a
School endpoint called with the new cookie. There are no automated tests.

## Forgot and change password  ·  #9–#11

<a id="e9"></a>
**[#9](#t9) · `POST /auth/forgot-password`** — built · in web

- [`user_accounts`](../../models/identity/UserAccount.java) — *reads*: `normalizedEmail`, `status` — a code is made only for an `ACTIVE` account
- [`one_time_codes`](../../models/identity/OneTimeCode.java) — *insert or updates*: `purpose` = `RESET_PASSWORD`, `codeHash`, `expiresAt` and the count

### Request and response

<table>
<tr><th align="left">Request body</th><th align="left">Response body</th></tr>
<tr valign="top">
<td><pre>
{
  "emailAddress": "sunita@gmail.com"   // REQUIRED
}
</pre></td>
<td><pre>
200 OK

{
  "codeSent": true,
  "nextStep": "We sent a new 6-digit code to
               sunita@gmail.com. It works for 15 minutes. ..."
}

codeSent false — no ACTIVE account with that email

400 VALIDATION_FAILED        — no email, or not an email
429 CODE_REQUESTED_TOO_OFTEN — "try again in 57 second(s)"
</pre></td>
</tr>
</table>

**Every field on the request**

| Field | Required | What it accepts, and what its absence means |
|---|---|---|
| `emailAddress` | **yes** | Where the code goes. Somebody with no email asks their school for a code, [#14](#e14). |

**It is [#3](#e3) with `purpose` = `RESET_PASSWORD`.** `forgotPassword` runs `resendCode`, so the two
give the same answers and keep the same limits (one a minute, five an hour). The code works for 15
minutes. The app calls #9 from "Forgot password?", and #3 for "Send a new code" on the next screen.

**The answer is truthful, not "if that email has an account…"** (decided 2026-12-23). It shows whether an
email has an active account, as sign-up already does; the limits stop anybody filling an inbox.
`PENDING_VERIFICATION`, `SUSPENDED` and `DISABLED` accounts get `codeSent: false`.

**No phone, because SMS costs money in India.** It comes later, when there are paying schools.

**Tests.** 7 cases were run against the running app on 2026-12-23: an unverified account, an active one
(capitals in the email), again at once (429), no account, empty, not an email, and a suspended account.
There are no automated tests.

<a id="e10"></a>
**[#10](#t10) · `POST /auth/reset-password`** — built · in web

- [`user_accounts`](../../models/identity/UserAccount.java) — *reads*: `normalizedEmail` or `normalizedPhone`, `status`
- [`one_time_codes`](../../models/identity/OneTimeCode.java) — *reads*: `codeHash`, `expiresAt`, `wrongTries`; *deleted* once used
- [`user_accounts`](../../models/identity/UserAccount.java) — *updates*: `passwordHash`, `passwordChangedAt`, `failedLoginCount` = 0, `lockedUntil` = empty, `mustChangePassword` = false
- [`auth_sessions`](../../models/identity/AuthSession.java) — *updates*: every open session ended, `endReason` = `PASSWORD_CHANGED`; *insert*: one for this device

### Request and response

<table>
<tr><th align="left">Request body</th><th align="left">Response body</th></tr>
<tr valign="top">
<td><pre>
{
  "login": "sunita@gmail.com",      // REQUIRED, email or phone
  "code": "482913",                 // REQUIRED
  "newPassword": "Green-Apple-77"   // REQUIRED
}
</pre></td>
<td><pre>
200 OK — the same body as #5
Sets the idtoken and refreshtoken cookies.

400 VALIDATION_FAILED    — a field missing
400 CODE_INVALID
400 PASSWORD_TOO_WEAK
400 PASSWORD_TOO_LONG
400 PHONE_NUMBER_INVALID — login is neither
403 ACCOUNT_NOT_ACTIVE   — right code, but
                           suspended or disabled
</pre></td>
</tr>
</table>

**Every field on the request**

| Field | Required | What it accepts, and what its absence means |
|---|---|---|
| `login` | **yes** | A phone works too, for somebody whose code came from their school. |
| `code` | **yes** | From the email, or from the school ([#14](#e14)). |
| `newPassword` | **yes** | The same rules as [#1](#e1). |

**The order of the checks.** The code first: a wrong one counts as a wrong try, and five end it, like
[#2](#e2). Only after a right code does it say `ACCOUNT_NOT_ACTIVE`. Then the new password's rules: a
weak password does not use up the code, so the person can try another.

**What a reset changes.** The new password and `passwordChangedAt`; `mustChangePassword` off; the
sign-in lock and wrong-password count cleared, since proving the email is a better check than waiting
15 minutes. The code is deleted. Every open session ends with `endReason` = `PASSWORD_CHANGED`, so
whoever knew the old password is out on every device. Then this device is signed in, in the school used
most recently, as [#4](#e4) does. Last, an email says the password was changed.

**Tests.** 12 cases were run against the running app on 2026-12-23: a wrong code (one wrong try), a weak
password with the right code (code kept), empty, no account, the right code by phone on a locked account
(lock cleared, code deleted, both old sessions ended, two cookies), the same code again, the old devices
refused, the new device's who-am-i, the old password refused and the new one working, five wrong tries
ending the code, a suspended account, and a bad phone. There are no automated tests.

<a id="e11"></a>
**[#11](#t11) · `POST /auth/change-password`** — built · in web

- [`user_accounts`](../../models/identity/UserAccount.java) — *reads*: `passwordHash`; *updates*: `passwordHash`, `passwordChangedAt`, `mustChangePassword` = false
- [`auth_sessions`](../../models/identity/AuthSession.java) — *updates*: this session's `authenticatedAt` = now; every other open session ended, `endReason` = `PASSWORD_CHANGED`

### Request and response

<table>
<tr><th align="left">Request body</th><th align="left">Response body</th></tr>
<tr valign="top">
<td><pre>
{
  "currentPassword": "Blue-Mango-42",  // REQUIRED
  "newPassword": "Green-Apple-77"      // REQUIRED
}
</pre></td>
<td><pre>
204 No Content

400 VALIDATION_FAILED      — a field missing
400 CURRENT_PASSWORD_WRONG — says how many
                             are left before
                             the lock
400 PASSWORD_UNCHANGED     — the same one
400 PASSWORD_TOO_WEAK
400 PASSWORD_TOO_LONG
401 NOT_SIGNED_IN
403 ACCOUNT_NOT_ACTIVE
409 ACCOUNT_LOCKED
</pre></td>
</tr>
</table>

**Every field on the request**

| Field | Required | What it accepts, and what its absence means |
|---|---|---|
| `currentPassword` | **yes** | So somebody who finds an open laptop cannot take the account. |
| `newPassword` | **yes** | The same rules as [#1](#e1), and not the current password. |

**This device stays signed in.** `passwordChangedAt` = now ends every session that started before it,
this one included, so this session's `authenticatedAt` also moves to now: the person has just proved
the password. Every other open session ends with `PASSWORD_CHANGED`. The cookies are not touched.

**A wrong current password is `400 CURRENT_PASSWORD_WRONG`, not `401`** (changed from the plan, 2026-12-23).
An app reads 401 as "signed out", and this person is still signed in. It counts towards the same lock as
[#4](#e4): the fifth wrong one in a row, here or at sign-in, locks both for 15 minutes, so nobody at an
open laptop can keep guessing. A locked account gets `409 ACCOUNT_LOCKED` even with the right password.

**An email says the password was changed**, the last step, as in [#10](#e10).

**Tests.** 12 cases were run against the running app on 2026-12-23: not signed in, empty, a wrong
current password (count 1), the same password, a weak one, the right one (count back to 0, device B
ended), device A's who-am-i and refresh still working, device B refused, the old password refused at
sign-in and the new one working, the fifth wrong one locking, the right one while locked, and a suspended
account. There are no automated tests.

## Staff access  ·  #12–#17

<a id="e12"></a>
**[#12](#t12) · `POST /schools/current/staff/{staffId}/user-account`** — built 2026-12-28 · in web

- [`auth_sessions`](../../models/identity/AuthSession.java) — *reads*: the caller's session, open, and the membership it has open
- [`school_memberships`](../../models/identity/SchoolMembership.java) — *reads*: the caller's, which must be `ACTIVE` with `SCHOOL_ADMIN`; the staff member's, if they have one; every school of the login the invite joins
- [`staff`](../../models/people/staff/Staff.java) — *reads*: `fullName`, `emailAddress`, `phoneNumber`
- [`roles`](../../models/identity/Role.java) — *reads*: every `roleKey` must be an active role of this school
- [`user_accounts`](../../models/identity/UserAccount.java) — *reads*: does this email or phone already have a login; *insert*: one with `status` = `INVITED` and no password when it does not
- [`school_memberships`](../../models/identity/SchoolMembership.java) — *insert*: `personType` = `STAFF`, `personDocsId`, `roleKeys`, `status` = `INVITED`; *update* `roleKeys` when sent again
- [`one_time_codes`](../../models/identity/OneTimeCode.java) — *insert*: `purpose` = `INVITE`, `schoolMembershipDocsId`, `codeHash`, `expiresAt`; *update* with a new code when sent again

### Request and response

<table>
<tr><th align="left">Request body</th><th align="left">Response body</th></tr>
<tr valign="top">
<td><pre>
Path:  {staffId}

{
  "roleKeys": ["TEACHER"]   // REQUIRED, at least one
}
</pre></td>
<td><pre>
200 OK

{
  "schoolMembershipDocsId": "67b11223dc3f7d0099887766",
  "userAccountDocsId": "67b11223dc3f7d0011223344",
  "staffDocsId": "67aa15d9dc3f7d0044444444",
  "fullName": "Priya Nair",
  "status": "INVITED",
  "roleKeys": ["TEACHER"],
  "hadLoginAlready": false,
  "sentAgain": false,
  "inviteExpiresAt": "2027-01-04T13:28:16Z",
  "emailed": true,
  "inviteCode": null,
  "nextStep": "We emailed priya@school.in a 6-digit code..."
}
</pre></td>
</tr>
</table>

**Every field on the request**

| Field | Required | What it accepts, and what its absence means |
|---|---|---|
| `roleKeys` | **yes** | What they may do in this school, at least one. Each must be an active role of this school (a new school has `SCHOOL_ADMIN`, `PRINCIPAL`, `TEACHER`, `ACCOUNTANT`, `FRONT_OFFICE` and `GUARDIAN`). Repeats are dropped. The email and phone are not asked: they come from the Staff record. |

**What it checks, in order**

1. **The school is live and paying**, the same two gates as every staff write (in the controller).
2. **An open sign-in**, checked against the saved session as [#5](#e5) does → `401 NOT_SIGNED_IN`.
3. **The caller is an active `SCHOOL_ADMIN` of this school**, read from the membership the session has open → `403 NOT_ALLOWED`. Steps 2 and 3 are gate 5, `ActionGate.requireSchoolAdmin`, in the controller since 2026-12-29, shared with [#15](#e15).
4. **The staff member is in this school** → `404 STAFF_NOT_FOUND`. **The roles are active roles here** → `400 ROLE_NOT_FOUND`, and the message lists the school's roles.
5. **They have not joined already.** A membership that is `ACTIVE` or `SUSPENDED` → `409 ALREADY_HAS_LOGIN` (for a suspended one the message says to resume it instead). That covers inviting yourself. One that is `ENDED` ([#16](#e16)) is **invited back** on the same row, as `INVITED` again (since 2026-12-29). One that is still `INVITED` is **sent again**: a new code, the roles replaced, `sentAgain` = true. Within a minute of the last code, or a sixth in an hour → `429 CODE_REQUESTED_TOO_OFTEN`.
6. **Which login the invite joins.** The staff record's email or phone may already have an Orbit Sphere login (a teacher at two schools, or a parent here). Then the invite joins it, `hadLoginAlready` = true, and at [#13](#e13) they accept with **their own** password: the school never changes it. Only an `ACTIVE` login counts as one they had: a sign-up that never entered its code (`PENDING_VERIFICATION`) has no proven password, so it is joined with `hadLoginAlready` = false and they choose a password at #13, as #13 does. If the email and the phone belong to two different logins → `409 EMAIL_AND_PHONE_ON_TWO_LOGINS`. If that login is already another staff member of this school → `409 LOGIN_USED_BY_OTHER_STAFF`. If it was turned off → `409 LOGIN_NOT_ACTIVE`. With no login, a new one is made: `INVITED`, the staff record's name, email and phone, **no password**. A staff record with no email and no phone → `400 STAFF_HAS_NO_EMAIL_OR_PHONE`. **The phone is put in the login's form first** (`9876543210` becomes `+919876543210`, as sign-up does), so it matches a login that already has it. A phone that is not a mobile number is left off the login when there is an email; with no email either → `400 STAFF_PHONE_INVALID`.
7. **Where the code goes.** The login's own email, else the staff record's. With neither, `inviteCode` shows it to the admin, once, **only when the login is in no other school**; otherwise → `409 NO_WAY_TO_SEND_CODE`, because one school's admin could then get into another school. (Staff made with people #1 always have an email, so this only happens when one was removed.)
8. **Saved together** (`@Transactional`): the login, the membership and the code. The email is sent last.

**The email** says who invited them, to which school, as what, the code and until when it works
(a readable date in the school's time zone), and whether to choose a password or use their own.
Sent again, it adds that the old code no longer works. With `app.mail.enabled=false` it is written to
the server log; `emailed` is then false.

**Signing up over an invite is refused.** [#1](#e1) with an email that has an `INVITED` login answers
`409 LOGIN_TAKEN`, telling them to use the code from the invite. Sign-in ([#4](#e4)) refuses an `INVITED`
login with `401 INVALID_CREDENTIALS`, since it has no password yet. Withdrawing the invite ([#16](#e16))
deletes such a login when no other invite waits on it, so the email is free to sign up again.

**Tests.** 15 cases were run on 2026-12-28 against a copy of the app on a scratch database (dropped
afterwards; the real counts were the same before and after): not signed in, no roles, an unknown role,
an unknown staff id, a new invite (a new `INVITED` login with no password, one code, the code in the log),
the same again at once (429), the owner inviting themself (409), a staff member whose email already had a
login (joins it, `hadLoginAlready` true), sign-up over the invite (409), a caller without `SCHOOL_ADMIN`
(403), sent again after a minute (roles replaced, still one code row, "no longer works" in the email), a
staff member with no email (`inviteCode` shown, not in the log), email and phone on two logins (409),
the login of another staff member (409), and no password in the log. There are no automated tests.

<a id="e13"></a>
**[#13](#t13) · `POST /auth/accept-invite`** — built 2026-12-29 · in web

- [`user_accounts`](../../models/identity/UserAccount.java) — *reads*: by `normalizedEmail` or `normalizedPhone`; `status`, `passwordHash`, the lock
- [`one_time_codes`](../../models/identity/OneTimeCode.java) — *reads*: every waiting `INVITE` code of that login; *updates* `wrongTries` on a wrong code; *deleted* once used
- [`school_memberships`](../../models/identity/SchoolMembership.java) — *reads*: the one the code names, which must still be `INVITED`; *updates*: `status` = `ACTIVE`, `joinedAt`, `lastUsedAt`
- [`user_accounts`](../../models/identity/UserAccount.java) — *updates*, for a new login: `passwordHash`, `passwordChangedAt`, `status` = `ACTIVE`; for every login: `emailVerifiedAt` when it has an email and was not proved yet, `lastLoginAt`, the lock cleared
- [`auth_sessions`](../../models/identity/AuthSession.java) — *insert*: a session with this school open
- [`schools`](../../models/core/School.java) — *reads*: the names of their schools, for the answer

### Request and response

<table>
<tr><th align="left">Request body</th><th align="left">Response body</th></tr>
<tr valign="top">
<td><pre>
{
  "login": "priya@school.in",    // REQUIRED, email or phone
  "code": "482913",              // REQUIRED
  "password": "Green-Apple-77"   // REQUIRED
}
</pre></td>
<td><pre>
200 OK — the same body as #5, with "current"
the inviting school.
Sets the idtoken and refreshtoken cookies.

400 CODE_INVALID
400 PASSWORD_TOO_WEAK   — a new login
401 INVALID_CREDENTIALS — a login they already had,
                          not their own password
403 ACCOUNT_NOT_ACTIVE
409 ACCOUNT_LOCKED
</pre></td>
</tr>
</table>

**Every field on the request**

| Field | Required | What it accepts, and what its absence means |
|---|---|---|
| `login` | **yes** | The email or phone the school invited. With no @ it is read as a phone, as at [#4](#e4). |
| `code` | **yes** | From the invite. |
| `password` | **yes** | A **new** one for a new login. **Their own** for somebody who already has one, so an invite can never change it. |

**What it does, in order**

1. **Finds the login and its waiting invites.** One login can hold one invite per school, so the code is
   compared with each of them; the one it matches says which school. An unknown login, a wrong code, a
   used one, one older than 7 days or one tried five times all get the same `400 CODE_INVALID`. **A
   wrong code is a wrong try on every waiting invite of that login**, since nothing says which school
   it was meant for.
2. **The invite must still be waiting.** If the school withdrew it (the membership is no longer
   `INVITED`), the code is deleted and the answer is the same `CODE_INVALID`.
3. **The password.** A turned-off login → `403 ACCOUNT_NOT_ACTIVE`. **A login they already had
   (`ACTIVE`)**: their own password, with the same lock as [#4](#e4): a wrong one → `401
   INVALID_CREDENTIALS` (the code stays usable), the fifth in a row → `409 ACCOUNT_LOCKED`. **A new login
   (`INVITED`, or a sign-up that was never finished)**: the password they choose, with the sign-up rules
   → `400 PASSWORD_TOO_WEAK`; it becomes `ACTIVE`.
4. **The email is proved** when the login has one, because that is where the code went.
5. **The membership becomes `ACTIVE`**, with `joinedAt` and `lastUsedAt`. The code is deleted.
6. **Signs them in with this school open**, exactly as [#4](#e4) does after a good password, so every
   `/schools/current` endpoint works at once.

**Tests.** 12 cases were run on 2026-12-29 against a copy of the app on a scratch database (dropped
afterwards; the real counts were the same before and after): empty, an unknown login, a wrong code (one
wrong try saved), a weak password, a new login accepting (ACTIVE, email proved, membership ACTIVE, code
gone, cookies set, who-am-I and the school's staff list working), the same code again, signing in with
the new password, an existing login with a new password (401, the count went up, the code kept), the
same with their own password (200, and their password unchanged), accepting by phone, the right code
after five wrong ones (refused), and a withdrawn invite (refused, code deleted). No password was written
to the log. There are no automated tests.

<a id="e14"></a>
**[#14](#t14) · `POST /schools/current/memberships/{membershipId}/password-code`** — planned

- [`school_memberships`](../../models/identity/SchoolMembership.java) — *reads*: the row must be in this school, and the account must have no other school
- [`user_accounts`](../../models/identity/UserAccount.java) — *reads*: `normalizedEmail` — must be empty
- [`one_time_codes`](../../models/identity/OneTimeCode.java) — *insert or updates*: `purpose` = `RESET_PASSWORD`, `codeHash`, `expiresAt` and the count

### Request and response

<table>
<tr><th align="left">Request body</th><th align="left">Response body</th></tr>
<tr valign="top">
<td><pre>
Path:  {membershipId}

No body — POST with nothing.
</pre></td>
<td><pre>
200 OK

{
  "code": "482913",
  "expiresAt": "2026-12-17T11:21:56Z"
}

409 CODE_GOES_TO_EMAIL        — they have an email, so
                                they use #9
409 BELONGS_TO_ANOTHER_SCHOOL — this school may not
                                open that login
403 NOT_ALLOWED
</pre></td>
</tr>
</table>

**No request fields.** Adding staff already asks for an email today, so this is only for people saved
without one.

<a id="e15"></a>
**[#15](#t15) · `GET /schools/current/memberships?status=&roleKey=&personType=`** — built 2026-12-29 · in web

- [`auth_sessions`](../../models/identity/AuthSession.java), [`school_memberships`](../../models/identity/SchoolMembership.java), [`user_accounts`](../../models/identity/UserAccount.java) — *reads*: the caller's session, login and membership, for the admin gate
- [`school_memberships`](../../models/identity/SchoolMembership.java) — *reads*: one page of this school's rows, filtered by `status`, `roleKeys` and `personType`
- [`user_accounts`](../../models/identity/UserAccount.java) — *reads*: the logins of that page only, in one read

### Request and response

<table>
<tr><th align="left">Request body</th><th align="left">Response body</th></tr>
<tr valign="top">
<td><pre>
Query:  status      optional, one MembershipStatus
        roleKey     optional, such as TEACHER
        personType  optional, STAFF, GUARDIAN or STUDENT
        page        optional, from 0
        size        optional, 1 to 100, default 20
        sort        optional, createdAt, joinedAt,
                    lastUsedAt or status, then ,asc
                    or ,desc. Default: newest first

No body — GET.
</pre></td>
<td><pre>
200 OK

{
  "content": [
    {
      // the membership
      "schoolMembershipDocsId": "67b11223dc3f7d0099887766",
      "personType": "STAFF",
      "personDocsId": "67aa15d9dc3f7d0044444444",
      "roleKeys": ["TEACHER"],
      "status": "ACTIVE",
      "accountOwner": false,
      "invitedAt": "2026-12-28T13:28:16Z",
      "joinedAt": "2026-12-29T07:20:00Z",
      "lastUsedAt": "2026-12-29T08:12:00Z",
      "statusChangedAt": "2026-12-29T07:20:00Z",
      "statusReason": null,
      "version": 2,
      // the login
      "userAccountDocsId": "67b11223dc3f7d0011223344",
      "fullName": "Priya Sharma",
      "emailAddress": "priya@school.in",
      "phoneCountryCode": "+91",
      "phoneNumber": "9876501234",
      "loginStatus": "ACTIVE",
      "lastLoginAt": "2026-12-29T08:12:00Z"
    }
  ],
  "page": 0, "size": 20,
  "totalElements": 1, "totalPages": 1
}
</pre></td>
</tr>
</table>

**No request body.** `version` is on every row because [#16](#e16) needs it.

**Who may ask.** Only an active `SCHOOL_ADMIN` of the open school, checked against the saved session
(**gate 5**, [`ActionGate.requireSchoolAdmin`](../../common/access/ActionGate.java), the same gate [#12](#e12)
now uses) → `401 NOT_SIGNED_IN` or `403 NOT_ALLOWED`. There is no live-or-paying gate: a suspended
school can still see who it has, as with the staff list.

**Not sortable by name.** The name is on the login, in another collection; sorting by it would mean
reading every login of the school for every page. `?sort=fullName` → `400 INVALID_SORT_FIELD`. An
unknown `status` or `personType` → `400 VALIDATION_FAILED`; `size` over 100 → `400 INVALID_PAGE_SIZE`.

**Tests.** 13 cases were run on 2026-12-29 against a copy of the app on a scratch database (dropped
afterwards; the real counts were the same before and after): not signed in, the owner seeing all three
(owner, an accepted teacher, an invited admin), each filter, a bad status, too big a page, a sort on the
name, page 2 of size 2, a sort on joinedAt, a teacher refused (403) for both this and #12, #12 still
inviting after its admin check moved into gate 5, and an idtoken kept from before a sign-out refused
(401). There are no automated tests.

<a id="e16"></a>
**[#16](#t16) · `POST /schools/current/memberships/{membershipId}/suspend` · `POST /schools/current/memberships/{membershipId}/resume` · `POST /schools/current/memberships/{membershipId}/end`** — built 2026-12-29

- [`auth_sessions`](../../models/identity/AuthSession.java), [`school_memberships`](../../models/identity/SchoolMembership.java), [`user_accounts`](../../models/identity/UserAccount.java) — *reads*: the caller's session, login and membership, for the admin gate
- [`school_memberships`](../../models/identity/SchoolMembership.java) — *reads*: the one named, in this school; *updates*: `status`, `statusChangedByDocsId`, `statusChangedAt`, `statusReason`
- [`auth_sessions`](../../models/identity/AuthSession.java) — *updates*, on suspend and end: every open session with this membership open, `active` = false, `endReason` = `ACCOUNT_CLOSED`, `endedByDocsId`
- [`one_time_codes`](../../models/identity/OneTimeCode.java) — *deletes*, when an invite is ended: its code
- [`user_accounts`](../../models/identity/UserAccount.java) — *reads*: the login, for the row in the answer; *deletes*, when an invite is ended and the invite was what made the login (`INVITED`, no password yet) and no other school's invite is waiting on it
- [`school_memberships`](../../models/identity/SchoolMembership.java) — *reads*, in that case only: the login's other memberships, to see whether another invite waits

### Request and response

<table>
<tr><th align="left">Request body</th><th align="left">Response body</th></tr>
<tr valign="top">
<td><pre>
Path:  {membershipId}

{
  "reason": "Left in December.",  // REQUIRED to suspend or end,
                                  // optional to resume, max 500
  "version": 3                    // REQUIRED, from #15
}
</pre></td>
<td><pre>
200 OK — the row, as in #15, with the new status

400 REASON_REQUIRED
403 NOT_ALLOWED
404 MEMBERSHIP_NOT_FOUND
409 CONCURRENT_MODIFICATION  — version is out of date
409 STATUS_CHANGE_NOT_ALLOWED
409 ACCOUNT_OWNER_PROTECTED
409 OWN_ACCESS
</pre></td>
</tr>
</table>

**Every field on the request**

| Field | Required | What it accepts, and what its absence means |
|---|---|---|
| `reason` | to suspend or end | Why, up to 500 characters. Kept on the row as `statusReason` and shown in [#15](#e15). Resume clears it unless one is given. |
| `version` | **yes** | From [#15](#e15). |

**Which moves are allowed**

| Address | From | To |
|---|---|---|
| `/suspend` | `ACTIVE` | `SUSPENDED` |
| `/resume` | `SUSPENDED` | `ACTIVE` |
| `/end` | `ACTIVE`, `SUSPENDED` or `INVITED` | `ENDED`. Ending an invite **withdraws** it: its code is deleted, and so is the login when the invite made it (see below) |

Anything else → `409 STATUS_CHANGE_NOT_ALLOWED`, saying what is possible. **Ended is final here**; to let
somebody back in, [#12](#e12) invites them again on the same row.

**A withdrawn invite frees the email and phone (since 2027-01-01).** When the invite was what made the
login (it is still `INVITED`, so no password was ever set) and no other school's invite is waiting on
it, the login is deleted with the code. Left behind, it would hold the email and phone for ever: sign-up
([#1](#e1)) would answer `409 LOGIN_TAKEN` saying a school has invited them, and accept ([#13](#e13))
would have no code to take. The ended row keeps the old login's id, so [#15](#e15) shows it with no
login (`fullName`, `emailAddress` and the rest empty), and [#12](#e12) gives the row a new login when
they are invited back. A login they already had (`ACTIVE`) is never touched: it is theirs, not the
school's.

**Who can never be suspended or ended.** The person who set up the school → `409
ACCOUNT_OWNER_PROTECTED`; yourself → `409 OWN_ACCESS`. **There is no separate "last admin" refusal**
(the plan had `LAST_ADMIN`): the caller must be an active admin (gate 5) and cannot remove themself, so
at least one active admin always remains. The check would never run.

**Only a school admin**, through gate 5 as in [#15](#e15). **No live-or-paying gate**: a school that is
suspended or unpaid must still be able to take somebody's access away.

**It reaches them at once.** On suspend and end, every session with this school open ends, so [#5](#e5)
and [#7](#e7) refuse them straight away and sign-in ([#4](#e4)) no longer opens this school. Since phase 5
(2026-12-30) every other school endpoint checks the session and the membership too, so an `idtoken`
already given out is refused on their very next request.

**Tests.** 15 cases were run on 2026-12-29 against a copy of the app on a scratch database (dropped
afterwards; the real counts were the same before and after): suspend with no reason, an old version, no
version; a good suspend (who-am-I and refresh then refused for them, signing in opens no school);
suspending again; resume with no reason (signing in opens the school again); ending the owner (409);
an admin suspending themself (409); a teacher trying (403); an unknown id (404); ending an invite (its
code then refused at #13); resuming an ended one (409); inviting the ended one back with #12 and them
accepting; and a second admin, not the owner, suspending a teacher. There are no automated tests.

<a id="e17"></a>
**[#17](#t17) · `POST /auth/switch-school`** — planned

- [`school_memberships`](../../models/identity/SchoolMembership.java) — *reads*: the row must be this account's and `ACTIVE`; *updates*: `lastUsedAt`
- [`auth_sessions`](../../models/identity/AuthSession.java) — *updates*: `schoolId`, `schoolMembershipDocsId`

### Request and response

<table>
<tr><th align="left">Request body</th><th align="left">Response body</th></tr>
<tr valign="top">
<td><pre>
{
  "schoolMembershipDocsId": "67b11223dc3f7d0099887766"  // REQUIRED
}
</pre></td>
<td><pre>
200 OK — the same body as #5
A new idtoken for the school just opened.

403 MEMBERSHIP_NOT_ACTIVE — INVITED, SUSPENDED or
                            ENDED
401 NOT_SIGNED_IN
</pre></td>
</tr>
</table>

**Every field on the request**

| Field | Required | What it accepts, and what its absence means |
|---|---|---|
| `schoolMembershipDocsId` | **yes** | One of the rows from [#5](#e5). Not a school id, because one person can be both staff and a parent in one school. |

## Platform users  ·  #18 to #22

<a id="e18"></a>
**[#18](#t18) · `GET /platform/auth/me`** — built, with the platform guard · in web

- [`auth_sessions`](../../models/identity/AuthSession.java) — *reads*: the session in the idtoken, the same check as [#5](#e5)
- [`user_accounts`](../../models/identity/UserAccount.java) — *reads*: `status`, `platformUser`, `platformUserSince`

### Request and response

<table>
<tr><th align="left">Request</th><th align="left">Response body</th></tr>
<tr valign="top">
<td><pre>
No body.
Needs the idtoken cookie.
</pre></td>
<td><pre>
200 OK

{
  "userAccountDocsId": "6765a1f0c2b3d4e5f6a7b8c9",
  "fullName": "Sunita Rao",
  "emailAddress": "sunita@gmail.com",
  "platformUserSince": "2026-12-23T06:20:00Z",
  "mustChangePassword": false
}

401 NOT_SIGNED_IN
403 ACCOUNT_NOT_ACTIVE
403 NOT_PLATFORM_USER
</pre></td>
</tr>
</table>

**Decided 2026-12-23: a platform user is a normal login with `platformUser` = true.** They sign up
([#1](#e1)), prove the email ([#2](#e2)) and sign in ([#4](#e4)) like everybody else, and get forgot,
reset and change password, the lock and sign-out for free. There is no second sign-in, no
`PLATFORM_ADMIN` membership and no settings login, and there can be any number of platform users.

**The platform guard.** Every `/platform/**` endpoint runs the same check as #18 before it starts
([`PlatformGuardConfig`](../../config/PlatformGuardConfig.java)): no sign-in → `401 NOT_SIGNED_IN`;
signed in but `platformUser` is not true → `403 NOT_PLATFORM_USER`. It reads the account on every
request, so turning the flag off works on the very next request. One guard covers a new platform
endpoint the day it is written. Not guarded: `/platform/auth/**`, which checks itself, and a browser's
CORS preflight, which carries no cookie.

**The guard is always on.** There is no setting to switch it off: to use the platform screens,
sign in as a platform user.

**`platformUser` is never read from a request.** Sign-up ignores it (tested: sending
`"platformUser": true` saves `false`). The first platform user is set by hand in the database:

```js
db.user_accounts.updateOne(
  { normalizedEmail: "you@example.com" },
  { $set: { platformUser: true, platformUserSince: new Date() } })
```

**A platform user sees no school's data.** `/schools/current/...` still needs a membership. Running
the platform and working in a school stay separate.

**`mustChangePassword` is in the answer too** (added 2026-12-28), and in #23's. A platform user added
with [#19](#e19) starts with the password the admin emailed, so it is true until they change it with
[#11](#e11). The web app's platform area shows a change-password box that cannot be closed while it is
true; its only other way out is signing out.

**After sign-in or verify, the web app sends a platform user with no school to `/platform`**, not to
"Set up your school" (`web/src/public/lib/home.js`). Who am I says `needsSchoolSetup: true` for them,
because they belong to no school.

**Who am I ([#5](#e5)) also returns `platformUser`**, so the app knows to show the platform menu.

**Tests.** 16 cases were run against the running app on 2026-12-23: no cookie on a platform endpoint and
on #18, sign-up sending `platformUser: true`, a normal user refused on both, who-am-i showing false then
true, the flag set by hand and both answering 200, a POST through the guard, a CORS preflight, a bad
idtoken, the flag turned off (403 at once), after sign-out (401), the guard switched off, and a school
endpoint unchanged. There are no automated tests.

<a id="e19"></a>
**[#19](#t19) · `POST /platform/users`** — built · in web (changed 2026-12-23: it makes a new account)

- [`user_accounts`](../../models/identity/UserAccount.java) — *reads*: `normalizedEmail`; *inserts*: the new account, PENDING_VERIFICATION, with `platformUser`, `platformUserSince`, `platformUserAddedByDocsId` and `mustChangePassword` = true
- [`one_time_codes`](../../models/identity/OneTimeCode.java) — *inserts*: a VERIFY_EMAIL code

### Request and response

<table>
<tr><th align="left">Request</th><th align="left">Response body</th></tr>
<tr valign="top">
<td><pre>
{
  "fullName": "Ravi Kumar",
  "emailAddress": "ravi@gmail.com",
  "password": "Welcome#2027"
}

Needs the idtoken cookie
of a platform user.
</pre></td>
<td><pre>
201 Created

{
  "userAccountDocsId": "6765a1f0c2b3d4e5f6a7b8d1",
  "fullName": "Ravi Kumar",
  "emailAddress": "ravi@gmail.com",
  "status": "PENDING_VERIFICATION",
  "platformUserSince": "2026-12-23T10:15:00Z",
  "platformUserAddedByDocsId": "6765a1f0c2b3d4e5f6a7b8c9",
  "emailSent": true,
  "nextStep": "We emailed ravi@gmail.com their password
    and a 6-digit code. The code works for 5 minutes.
    After they verify their email, they must choose
    a new password."
}

400 VALIDATION_FAILED
400 PASSWORD_TOO_WEAK
401 NOT_SIGNED_IN          (the guard)
403 NOT_PLATFORM_USER      (the guard)
409 ACCOUNT_ALREADY_EXISTS
</pre></td>
</tr>
</table>

**Decided 2026-12-23: a platform user added here is always a new account, and the admin chooses the
first password.** The whole flow:

1. A platform user types the person's name, email and a first password.
2. A new account is saved: `PENDING_VERIFICATION`, `platformUser` = true, `mustChangePassword` = true,
   with a VERIFY_EMAIL code. Both are saved together (`@Transactional`).
3. **One email carries the password and the 6-digit code.** The code works for 5 minutes; if it runs
   out they use Send a new code ([#3](#e3)).
4. They verify with Enter the code ([#2](#e2)): email, code and that password. The account becomes
   ACTIVE and they are signed in.
5. Who am I ([#5](#e5)) says `mustChangePassword: true`, so the app asks them to choose their own
   password with [#11](#e11), which sets it back to false.

**Why the forced change.** An email is not a safe place for a password: anyone who sees it could sign
in as a platform user. Choosing their own straight away makes the emailed one useless.

**An email that already has an account is refused**, of any status: `409 ACCOUNT_ALREADY_EXISTS`.

**Sign-up cannot take over a waiting platform user.** Signing up with that email before it is verified
answers `409 LOGIN_TAKEN`; otherwise it would change the password the admin emailed.

**Email switched off (development).** The email is written to the server log, so the password is
**left out** of it ("not written to the log"); the code is there. `emailSent` is false and `nextStep`
says to give them the password yourself. The password is never logged.

**`platformUserAddedByDocsId` records who did it.** `updatedByDocsId` cannot: every write in this
backend is audited as `SYSTEM_PLATFORM`. For the first platform user, set by hand, it is empty.

**Taking the flag away is [#21](#e21).**

**Tests.** 16 cases were run on 2026-12-23 against a copy of the app using a separate, empty database,
dropped afterwards: not signed in (401), empty (400), a weak password (400), an email that has an
account, in capitals (409), a new email (201, PENDING_VERIFICATION, `emailSent` false, the code in the
log and the password not), the same again (409), sign-up over it (409 `LOGIN_TAKEN`), the list showing
it as PENDING_VERIFICATION, verify with a wrong password (400 `CODE_INVALID`), verify with the emailed
password (200, signed in, `mustChangePassword` true, `platformUser` true), `/platform/auth/me` (200), and
change password (204, `mustChangePassword` false). There are no automated tests.

<a id="e22"></a>
**[#22](#t22) · `POST /platform/users/{userAccountDocsId}/reinvite`** — built · in web

- [`user_accounts`](../../models/identity/UserAccount.java) — *reads* the account; *updates*: `passwordHash`, `passwordChangedAt`, `mustChangePassword` = true
- [`one_time_codes`](../../models/identity/OneTimeCode.java) — *reads* and *updates* its VERIFY_EMAIL code, or *inserts* one if the database already deleted it

### Request and response

<table>
<tr><th align="left">Request</th><th align="left">Response body</th></tr>
<tr valign="top">
<td><pre>
{
  "password": "Welcome#2028"
}

Needs the idtoken cookie
of a platform user.
The id is from #20.
</pre></td>
<td><pre>
200 OK

The same body as #19:
status PENDING_VERIFICATION,
emailSent and nextStep.

400 VALIDATION_FAILED
400 PASSWORD_TOO_WEAK
401 NOT_SIGNED_IN          (the guard)
403 NOT_PLATFORM_USER      (the guard)
404 PLATFORM_USER_NOT_FOUND
409 ALREADY_VERIFIED
429 CODE_REQUESTED_TOO_OFTEN
</pre></td>
</tr>
</table>

**Send the invite again, with a new password.** For a platform user added with [#19](#e19) who never
verified: the email was lost, or the code ran out. **The admin must type a new password**; it and a new
6-digit code go out in the same email as #19. The old password and the old code stop working, and the
email says so.

**The checks, in order:**

1. No account with that id, or not a platform user → `404 PLATFORM_USER_NOT_FOUND`.
2. Already verified → `409 ALREADY_VERIFIED`. They use forgot password ([#9](#e9)) instead.
3. The password rules, the same as sign-up → `400 PASSWORD_TOO_WEAK`.
4. One a minute, five an hour, shared with Send a new code ([#3](#e3)) → `429 CODE_REQUESTED_TOO_OFTEN`
   with how long to wait. Just after #19 that means waiting a minute.
5. Saved together (`@Transactional`): the new password, `mustChangePassword` = true, the new code. A code
   row the database already deleted (an hour after it ran out) is made again.
6. The email; with email switched off the password is left out of the logged copy, as in #19.

**The invite email is shared with #19** through `PlatformAuthServiceUtils.inviteEmailText`, so both say
the same thing; only the re-sent one adds that the old password and code no longer work.

**Tests.** 18 cases were run on 2026-12-23 against a copy of the app using a separate, empty database,
dropped afterwards: not signed in (401), an unknown id and a normal account (404), a verified platform
user (409), empty and a weak password (400), at once after adding (429), a reinvite (200, a different
code), verify with the old code and old password and with the new code and old password (both 400),
with the new code and new password (200, `mustChangePassword` true), `/platform/auth/me` (200), reinvite
after verifying (409), a reinvite whose code row was already deleted (200, and the new code verifies),
neither password in the log, and the first email without the "before" line. There are no automated
tests.


<a id="e23"></a>
**[#23](#t23) · `POST /platform/auth/sign-in`** — built 2026-12-25 · in web

- [`user_accounts`](../../models/identity/UserAccount.java) — everything [#4](#e4) reads and updates; then *reads*: `platformUser`, `platformUserSince`
- [`auth_sessions`](../../models/identity/AuthSession.java) — *inserts* the session as [#4](#e4) does; *updates* it closed again when the account turns out not to be a platform user

### Request and response

<table>
<tr><th align="left">Request</th><th align="left">Response body</th></tr>
<tr valign="top">
<td><pre>
POST /platform/auth/sign-in
No cookie needed.

{
  "login": "sunita@gmail.com",
  "password": "Welcome#2027",
  "accessKey": "orbit-platform-dev-key"
}
</pre></td>
<td><pre>
200 OK  + idtoken and refreshtoken cookies, as #4

{
  "userAccountDocsId": "6765a1f0c2b3d4e5f6a7b8c9",
  "fullName": "Sunita Rao",
  "emailAddress": "sunita@gmail.com",
  "platformUserSince": "2026-12-23T06:20:00Z",
  "mustChangePassword": false
}

403 PLATFORM_KEY_INVALID    checked first, before any read
401 INVALID_CREDENTIALS     then everything #4 can say:
409 ACCOUNT_LOCKED
403 EMAIL_NOT_VERIFIED
403 ACCOUNT_NOT_ACTIVE
403 NOT_PLATFORM_USER       the session is ended; no cookie is set
</pre></td>
</tr>
</table>

**Why a second sign-in, after deciding on 2026-12-23 that there would be none.** The platform web app
wants an extra door: before it even shows a sign-in form it asks for an access key, and the key goes
with the sign-in so the backend checks it too. #4 is unchanged and a platform user can still use it;
#23 is what the platform app calls. The key is `app.platform.access-key`, set by the
`PLATFORM_ACCESS_KEY` environment variable, with a development fallback the web app knows.

**The key is not a secret from the browser.** It is in the web app's source, so it hides the platform
sign-in from a casual visitor; it does not protect the platform. What protects the platform is the
same as before: the password, and `platformUser` = true on the account, checked here and by the
guard on every `/platform/**` request.

**Steps**

1. The access key, compared in constant time, before any database read. Wrong: 403 PLATFORM_KEY_INVALID.
2. [#4](#e4) exactly, through `AuthService.signIn`: the lock, the wrong-password count and every refusal are shared, not copied.
3. The account must have `platformUser` = true. If not, the session #4 just inserted is set inactive with `endReason` SIGNED_OUT and the answer is 403 NOT_PLATFORM_USER, so no cookie is ever handed out for it.
4. The same body as [#18](#e18), and the same two cookies as #4, set by `SignInCookies`, which #4 and #23 now share.

<a id="e20"></a>
**[#20](#t20) · `GET /platform/users`** — built · in web

- [`user_accounts`](../../models/identity/UserAccount.java) — *reads*: every account with `platformUser` = true

### Request and response

<table>
<tr><th align="left">Request</th><th align="left">Response body</th></tr>
<tr valign="top">
<td><pre>
No body.
Needs the idtoken cookie
of a platform user.
</pre></td>
<td><pre>
200 OK

[
  {
    "userAccountDocsId": "6765a1f0c2b3d4e5f6a7b8c9",
    "fullName": "Sunita Rao",
    "emailAddress": "sunita@gmail.com",
    "platformUserSince": "2026-12-23T06:20:00Z",
    "platformUserAddedByDocsId": null,
    "status": "ACTIVE"
  },
  {
    "userAccountDocsId": "6765a1f0c2b3d4e5f6a7b8d1",
    "fullName": "Ravi Kumar",
    "emailAddress": "ravi@gmail.com",
    "platformUserSince": "2026-12-23T10:15:00Z",
    "platformUserAddedByDocsId": "6765a1f0c2b3d4e5f6a7b8c9",
    "status": "ACTIVE"
  }
]

401 NOT_SIGNED_IN          (the guard)
403 NOT_PLATFORM_USER      (the guard)
</pre></td>
</tr>
</table>

**Every platform user, the oldest first.** Not paged: there are only ever a few. `platformUserAddedByDocsId`
is null for the first one, who was set by hand. A suspended platform user is listed with their
`status`; they cannot sign in, so they cannot use the platform pages.

**Index.** `account_platform_user` on `platformUserSince`, partial on `platformUser` = true, so it holds
only the platform users, however many accounts there are. Built with `app.mongo.sync-indexes=true`,
like every other index.

<a id="e21"></a>
**[#21](#t21) · `DELETE /platform/users/{userAccountDocsId}`** — built · in web

- [`user_accounts`](../../models/identity/UserAccount.java) — *reads*: the account and every platform user; *updates*: `platformUser` = false, `platformUserSince` and `platformUserAddedByDocsId` cleared

### Request and response

<table>
<tr><th align="left">Request</th><th align="left">Response body</th></tr>
<tr valign="top">
<td><pre>
No body. The id is from #20.
Needs the idtoken cookie
of a platform user.
</pre></td>
<td><pre>
204 No Content

401 NOT_SIGNED_IN          (the guard)
403 NOT_PLATFORM_USER      (the guard)
404 PLATFORM_USER_NOT_FOUND
409 LAST_PLATFORM_USER
</pre></td>
</tr>
</table>

**It removes the platform user, not the account.** They can still sign in, change their password and
use any school they belong to. They just cannot use the platform pages, from their very next request:
the guard reads the account every time, so no sign-out is needed.

**The checks, in order:**

1. No account with that id, or it is not a platform user → `404 PLATFORM_USER_NOT_FOUND`.
2. **No other ACTIVE platform user** → `409 LAST_PLATFORM_USER`. Without one, nobody could ever add a
   platform user again except by hand in the database. A suspended platform user does not count,
   because they cannot sign in.
3. Saved: `platformUser` = false; `platformUserSince` and `platformUserAddedByDocsId` cleared.
4. They get an email saying so.

**Removing yourself is allowed**, when another active platform user is left.

**Tests for #20 and #21.** 18 cases were run on 2026-12-23 against a copy of the app using a separate,
empty database (so the real platform users did not count), dropped afterwards: not signed in (401), a
normal login on both (403), the list with one and with two (oldest first), removing the only one (409),
an unknown id and an account that is not a platform user (404), removing yourself while the only other
one is suspended (409), removing another (204, the flag cleared, the email sent, their next request
403, they can still sign in), the removed one added again and then removing the one who added them
(204), and the last one removing themself (409). There are no automated tests.
