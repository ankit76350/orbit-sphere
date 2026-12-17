# controllers/identity — sign up, sign in, sign out, forgot password (API plan)

**Nothing here is built yet.** Written 2026-11-30, rewritten the same day around self sign-up, and
changed 2026-12-17 so that one login can belong to several schools.
Built endpoints will be marked **built** in the `#` column, the same way
[`examination`](../academics/examination/README.md) does it.

Mirrors [`models/identity`](../../models/identity/README.md) — `user_accounts`,
`school_memberships`, `auth_sessions`, `one_time_codes`, `roles`.

## What was decided

| Question | Answer |
|---|---|
| Cost | **₹0.** No paid service. Emails go through a free sending service (Brevo: about 300 a day free) using Spring Boot's free mail library. **No SMS.** |
| Who signs up | **A school owner, on their own.** They sign up, prove their email, then set up their school. |
| What happens after sign-up | **"Set up your school" comes next.** The account has **no school** until the setup form is filled in; then it gets a membership of the new school and full access. |
| Proving the email | **A 6-digit code by email**, before school setup. |
| The school's first days | **A free trial starts automatically** when the school is set up. |
| Staff | **Invited by the school admin**, with a code; they set their own password. |
| One person, several schools | **One login, one membership per school** — a parent with children at two schools, or a teacher who is also a parent. |
| Sign in with | **Email or phone number**, in one box, plus a password. |
| Forgot password | **A 6-digit code by email, ₹0.** A person with no email asks the school admin for a code. **Phone (SMS) comes later**, when there are paying schools — SMS in India always costs money. |

## The flow

```text
SCHOOL OWNER
  Sign up (name, email, password) ──► 6-digit code emailed
  Enter the code ───────────────────► email proved, signed in, no membership yet
  App sees "no school" ─────────────► "Set up your school" screen
  Fill in school + own details ─────► school made, its roles made, a trial started,
                                      owner's Staff record made, a membership
                                      made with role SCHOOL_ADMIN ──► full access

STAFF
  Admin adds them (POST /staff, exists) ──► invites them ──► a code goes to their email
  New to the platform ────► code + a new password ──────► signed in
  Already has a login ────► code + their own password ──► the school is added to it

FORGOT PASSWORD
  Email + "forgot password" ──► code emailed ──► code + new password ──► signed in,
                                                 every other device signed out
  No email on the account ────► the school admin gets a code to pass on
```

## How it works

**The account comes before the school.** [`UserAccount`](../../models/identity/UserAccount.java) is only
the login: name, email, phone, password. Which schools the person belongs to, who they are there and
their roles are in [`SchoolMembership`](../../models/identity/SchoolMembership.java), one row per
school. After sign-up there is none; school setup makes the first. Email and phone are **unique across
the platform**, so sign-in needs no school — the email alone finds the person.

**One school is open at a time.** Sign-in opens the membership used most recently, and #17 switches.

**A school can never take over a login another school also uses.** Its administrator changes only
their own school's memberships. Codes go to the person's email. An administrator sees a code only when
the account has **no email and no other school**.

**Two cookies, both `HttpOnly`** (scripts on the page cannot read them), `SameSite=Lax`, and
`Secure` in production (HTTPS only):

| Cookie | Holds | Lives | Why |
|---|---|---|---|
| `idtoken` | The signed token every endpoint already reads — `accountDocsId`, `sessionDocsId`, and once a school is open, `membershipDocsId`, `schoolId` and, for staff, `staffDocsId` | **15 minutes** | Short, so a stolen copy stops working quickly. Signed by the existing [`IdTokenCookie`](../../common/current/IdTokenCookie.java). |
| `refreshtoken` | A long random value; only its **hash** is saved, on the [`AuthSession`](../../models/identity/AuthSession.java) | **30 days** | Keeps the person signed in. Swapped for a new one on every refresh. Sent only to `/auth/*`. |

A person signed in **before** setting up their school has a token with no `schoolId`, so every
`/schools/**` endpoint refuses them (`TENANT_NOT_RESOLVED`, as today) — only `/auth/*` and school
setup work. That is the "no access until the school is set up" rule, and it needs no new code.

**Passwords** are stored with BCrypt (the free `spring-security-crypto` library), never as text. At
least 8 characters. **Five wrong passwords lock the account for 15 minutes.**

**Codes** are 6 random digits, each in its own
[`OneTimeCode`](../../models/identity/OneTimeCode.java) row, so asking to reset a password cannot wipe
out a waiting invite. Only a hash is saved, made with a secret kept on the server
(`app.auth.code-secret`). Email and password-reset codes last **15 minutes**; invite codes **7 days**.
**Five wrong tries and the code stops working.** A new code replaces the old one for the same purpose,
and is refused within a minute of the last or after five in an hour.

**Suspending somebody** ends their sessions at once, but an `idtoken` already given out keeps working
until it runs out — 15 minutes at most.

**Email in development costs nothing and needs no account**: with `app.mail.enabled=false` the code
is written to the server log instead of sent. In production, `app.mail.enabled=true` and the SMTP
settings of the free sending service.

**No full Spring Security.** One small request filter plus the BCrypt library does what is needed
and fits the existing resolvers and `ActionGate`.

# The endpoints

| # | Method and endpoint | What it is for | Who |
|---|---|---|---|
| <a id="t1"></a>#1 | `POST /auth/sign-up` | **Sign up** — name, email, optional phone, password. The account starts `PENDING_VERIFICATION`, and a code is emailed. | Anyone |
| <a id="t2"></a>#2 | `POST /auth/verify-email` | The emailed code. `PENDING_VERIFICATION` → `ACTIVE`, and **signed in** (no school yet). | Anyone with a code |
| <a id="t3"></a>#3 | `POST /auth/resend-code` | A new code, for sign-up or a password reset. Once a minute at most. | Anyone |
| <a id="t4"></a>#4 | `POST /auth/sign-in` | **Sign in** — email or phone, and password. Sets both cookies. | Anyone |
| <a id="t5"></a>#5 | `GET /auth/me` | Who am I — name, email, the open school (or none) and roles, every school they belong to, and **`needsSchoolSetup`**, which tells the app to show the setup screen. | Signed in |
| <a id="t6"></a>#6 | `POST /auth/sign-out` | **Sign out** — ends this device's session, clears both cookies. | Signed in |
| <a id="t7"></a>#7 | `POST /auth/refresh` | A new `idtoken` and `refreshtoken`. The app calls it quietly every 15 minutes. | A signed-in device |
| <a id="t8"></a>#8 | `POST /auth/school-setup` | **Set up my school** — the school's details and the owner's own. Makes the school, its roles, a trial, the owner's Staff record and their membership. A new `idtoken` with the `schoolId`. | Signed in, no school yet |
| <a id="t9"></a>#9 | `POST /auth/forgot-password` | Email a reset code. **Always the same answer**, whether or not the email has an account. | Anyone |
| <a id="t10"></a>#10 | `POST /auth/reset-password` | The code and a new password. Every device signed out, then signed in here. | Anyone with a code |
| <a id="t11"></a>#11 | `POST /auth/change-password` | Current password and a new one. Every **other** device signed out. | Signed in |
| <a id="t12"></a>#12 | `POST /schools/current/staff/{staffId}/user-account` | **Invite a staff member** — their roles. An `INVITED` membership, a login if they have none, and a 7-day code by email. | School admin |
| <a id="t13"></a>#13 | `POST /auth/accept-invite` | The invite code and a password: a new one for a new login, their own for somebody who already has one. The membership becomes `ACTIVE`, and they are signed in. | Anyone with a code |
| <a id="t14"></a>#14 | `POST /schools/current/memberships/{membershipId}/password-code` | **A reset code for somebody with no email**, shown once to the admin to pass on; used with #10. Refused if they have an email or another school. | School admin |
| <a id="t15"></a>#15 | `GET /schools/current/memberships?status=&roleKey=` | Who has access to this school, their roles and status. | School admin |
| <a id="t16"></a>#16 | `POST /schools/current/memberships/{membershipId}/suspend`, `/resume` and `/end` | Stop someone using **this** school. Sessions open in it are ended; their other schools are not touched. | School admin |
| <a id="t17"></a>#17 | `POST /auth/switch-school` | Open another of my schools, or my parent view of the same one. A new `idtoken`. | Signed in, with more than one membership |

## The request bodies

```text
#1  POST /auth/sign-up
    { "fullName": "Sunita Rao", "emailAddress": "sunita@gmail.com",
      "phoneNumber": "9876543210",          // optional
      "password": "…" }
    -> 201 { "userAccountDocsId": "…", "status": "PENDING_VERIFICATION",
             "nextStep": "We sent a 6-digit code to sunita@gmail.com. It works for 15 minutes." }

#2  POST /auth/verify-email      { "emailAddress": "…", "code": "482913" }      -> 200 #5's body, cookies set
#3  POST /auth/resend-code       { "emailAddress": "…", "purpose": "VERIFY_EMAIL" | "RESET_PASSWORD" }
#4  POST /auth/sign-in           { "login": "sunita@gmail.com or 9876543210", "password": "…" }
                                                                                -> 200 #5's body, cookies set
#5  GET  /auth/me
    -> 200 { "userAccountDocsId", "fullName", "emailAddress", "phoneNumber", "status",
             "current": null, "memberships": [], "needsSchoolSetup": true, "mustChangePassword": false }
    // with a school, "current" is the open one and "memberships" lists all of them, each:
    // { "schoolMembershipDocsId", "schoolId", "schoolName", "subdomain", "personType",
    //   "personDocsId", "roleKeys": ["SCHOOL_ADMIN"], "status": "ACTIVE" }
#6  POST /auth/sign-out          no body
#7  POST /auth/refresh           no body                                        -> 200 { "expiresAt": "…" }

#8  POST /auth/school-setup
    { "school": { "schoolName", "subdomain", "defaultLocale", "defaultTimeZone", "countryCode",
                  "phoneNumber", "emailAddress", "addressLine", "city", "stateOrProvince", "postalCode" },
      "you":    { "dateOfBirth": "1980-04-12", "gender": "FEMALE", "phoneNumber": "…" } }
    // the school fields are SchoolCreateRequest's; accountHolderName is the account's fullName.
    // "you" is what a Staff record needs that sign-up did not ask for.
    -> 200 #5's body with the school filled in, needsSchoolSetup false, a new idtoken

#9  POST /auth/forgot-password   { "emailAddress": "…" }
    -> 200 { "nextStep": "If that email has an account, a code is on its way." }   // always
#10 POST /auth/reset-password    { "login": "…", "code": "…", "newPassword": "…" }
#11 POST /auth/change-password   { "currentPassword": "…", "newPassword": "…" }

#12 POST /schools/current/staff/{staffId}/user-account   { "roleKeys": ["TEACHER"] }
    // the email and phone come from the Staff record
    -> 200 { "schoolMembershipDocsId", "status": "INVITED", "inviteExpiresAt", "emailed": true,
             "inviteCode": null }           // the code itself only when there is no email and no other school
#13 POST /auth/accept-invite     { "login": "…", "code": "…", "password": "…" }
#14 POST /schools/current/memberships/{id}/password-code   no body  -> 200 { "code": "482913", "expiresAt" }
#16 POST /schools/current/memberships/{id}/suspend         { "reason": "…", "version": n }
#17 POST /auth/switch-school     { "schoolMembershipDocsId": "…" }  -> 200 #5's body, a new idtoken
```

## When it is refused

| Status | Code | When |
|---|---|---|
| 401 | `INVALID_CREDENTIALS` | Unknown email/phone, or wrong password. **One message for both**, so nobody can test which emails exist. |
| 403 | `EMAIL_NOT_VERIFIED` | The right password, but the sign-up code was never entered. The message says to enter it, or ask for a new one. |
| 409 | `ACCOUNT_LOCKED` | Five wrong passwords. The message says when it opens again. |
| 403 | `ACCOUNT_NOT_ACTIVE` | The account is `SUSPENDED` or `DISABLED`. Said only after the right password. |
| 403 | `MEMBERSHIP_NOT_ACTIVE` | #17 to a school where they are `INVITED`, `SUSPENDED` or `ENDED`. |
| 409 | `LOGIN_TAKEN` | Sign-up with an email or phone that another account already uses. |
| 400 | `CODE_INVALID` | Wrong, used, expired, made for something else, or out of tries. **One message for all of them.** |
| 429 | `CODE_REQUESTED_TOO_OFTEN` | A new code asked for within a minute of the last one, or a sixth in an hour. |
| 409 | `CODE_GOES_TO_EMAIL` | #14 for somebody who has an email; they use #9. |
| 409 | `BELONGS_TO_ANOTHER_SCHOOL` | #14 for somebody with a membership in another school. |
| 409 | `LAST_ADMIN` | #16 on the only person who can manage access to the school. |
| 400 | `PASSWORD_TOO_WEAK` | Under 8 characters, or the same as the email or phone. |
| 409 | `SCHOOL_ALREADY_SET_UP` | School setup by an account that already has a membership. A second school for one owner is made by the platform for now. |
| 409 | `SUBDOMAIN_TAKEN` | School setup with a subdomain another school has (the rules `POST /platform/schools` already applies). |
| 409 | `TRIAL_PLAN_NOT_SET` | School setup while the server has no trial plan configured (see "To settle", 2). |
| 401 | `NOT_SIGNED_IN` | No valid `idtoken` where one is needed — expired, missing or forged. |
| 401 | `SESSION_ENDED` | `/auth/refresh` with a session that was signed out, expired or replaced. |
| 409 | `ALREADY_HAS_LOGIN` | #12 for a staff member who already has one. |
| 403 | `NOT_ALLOWED` | #12–#16 by someone without the `SCHOOL_ADMIN` role. |

# Build order

| Phase | What you get at the end | Endpoints |
|---|---|---|
| **1** | **Sign up, prove the email, sign in, sign out** — an owner with no school yet | #1, #2, #3, #4, #5, #6, #7 |
| **2** | **Set up the school** — the owner gets their school, a trial, and full access | #8 |
| **3** | **Forgot and change password** | #9, #10, #11 |
| **4** | **Staff join by invite**, and the admin manages access | #12, #13, #14, #15, #16, #17 |
| **5** | **Every school endpoint needs a sign-in** — the guard switched on, `/local-user` dev-only, the API tester's Sign in screen moved to #4 | the filter |
| **6** | **Your own platform sign-in**, so `/platform/**` is protected too — one owner, credentials from server settings | `POST /platform/auth/sign-in` |

The guard (phase 5) comes after 1–4 on purpose: switching it on first would lock everybody out of the
API tester before there is a way back in.

**Permissions by role** (may a teacher publish report cards?) are **not** in this plan. They come
after phase 6, reading the `roles` document that school setup writes.

# Model changes — made 2026-12-17

| Where | Change |
|---|---|
| [`SchoolMembership`](../../models/identity/SchoolMembership.java) | **New.** `schoolId`, `personType`, `personDocsId`, `roleKeys` and a status for one school, moved off the account. |
| [`OneTimeCode`](../../models/identity/OneTimeCode.java) | **New.** One row per account and purpose, moved off the account. |
| [`UserAccount`](../../models/identity/UserAccount.java) | Only the login now. `phoneVerifiedAt` added; language and time zone use `SchoolLocale` and `SchoolTimeZone`. |
| [`AuthSession`](../../models/identity/AuthSession.java) | `schoolMembershipDocsId` added — what is open in this session. |
| [`UserAccountStatus`](../../models/identity/enums/UserAccountStatus.java) | `LOCKED` removed; `lockedUntil` already says it. |
| [`MembershipStatus`](../../models/identity/enums/MembershipStatus.java) | **New:** `INVITED`, `ACTIVE`, `SUSPENDED`, `ENDED`. |

The collections were empty when this was changed, so nothing had to be moved.

# New server settings

| Setting | Development | Production |
|---|---|---|
| `app.mail.enabled` | `false` — codes go to the server log | `true` |
| `spring.mail.host` / `port` / `username` / `password` | — | The free sending service's SMTP details (Brevo: `smtp-relay.brevo.com`, 587) |
| `app.mail.from` | — | e.g. `no-reply@<your-domain>` |
| `app.signup.trial-plan-code` | a plan you made | **The plan new schools trial on** |
| `app.signup.trial-days` | `30` | `30` |
| `app.auth.code-secret` | a built-in one (logs a warning) | **A long random value — required**, and different from the one below |
| `app.local-user.jwt-secret` | the built-in one (logs a warning) | **A long random value — required.** Phase 5 refuses to start in production without it, because the built-in one would let anyone forge a sign-in. |

# To settle before building

1. **15 minutes / 30 days** for the two cookies — fine for shared office computers?
2. **The trial plan.** Setup needs a plan to start the trial on. The plan says: you create a normal
   plan (`POST /platform/plans/drafts`, then publish it), and put its code in `app.signup.trial-plan-code`. Until that is
   set, setup is refused with `TRIAL_PLAN_NOT_SET` rather than making a school nobody can use.
3. **Is the school live straight after setup?** The plan says **yes** — setup also takes the school
   to `ACTIVE`, so gate 1 lets the owner work at once. The alternative is you approving each school.
4. **Lock for 15 minutes after 5 wrong passwords** — or longer?
5. **Sign-up needs an email** (the code goes there), and the phone is optional. Adding staff already
   asks for an email today, so #14 matters only for people saved without one — they sign in by phone, and the
   admin passes the code on.
