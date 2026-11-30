# controllers/identity — sign up, sign in, sign out, forgot password (API plan)

**Nothing here is built yet.** Written 2026-11-30, rewritten the same day around self sign-up.
Built endpoints will be marked **built** in the `#` column, the same way
[`examination`](../academics/examination/README.md) does it.

Mirrors [`models/identity`](../../models/identity/README.md) — `user_accounts`, `auth_sessions`,
`roles`.

## What was decided

| Question | Answer |
|---|---|
| Cost | **₹0.** No paid service. Emails go through a free sending service (Brevo: about 300 a day free) using Spring Boot's free mail library. **No SMS.** |
| Who signs up | **A school owner, on their own.** They sign up, prove their email, then set up their school. |
| What happens after sign-up | **"Set up your school" comes next.** The account has **no school** until the setup form is filled in; then it is linked to the new school and gets full access. |
| Proving the email | **A 6-digit code by email**, before school setup. |
| The school's first days | **A free trial starts automatically** when the school is set up. |
| Staff | **Invited by the school admin**, with a code; they set their own password. |
| Sign in with | **Email or phone number**, in one box, plus a password. |
| Forgot password | **A 6-digit code by email, ₹0.** A person with no email asks the school admin to reset it. **Phone (SMS) comes later**, when there are paying schools — SMS in India always costs money. |

## The flow

```text
SCHOOL OWNER
  Sign up (name, email, password) ──► 6-digit code emailed
  Enter the code ───────────────────► email proved, signed in, schoolId = null
  App sees "no school" ─────────────► "Set up your school" screen
  Fill in school + own details ─────► school made, its roles made, a trial started,
                                      owner's Staff record made, account linked:
                                      schoolId set, role SCHOOL_ADMIN ──► full access

STAFF
  Admin adds them (POST /staff, exists) ──► creates their login ──► a code
  (emailed if they have an email; otherwise the admin passes it on — WhatsApp, in person)
  Staff enters the code + a new password ──► signed in

FORGOT PASSWORD
  Email + "forgot password" ──► code emailed ──► code + new password ──► signed in,
                                                 every other device signed out
  No email on the account ────► the school admin resets it (a new invite code)
```

## How it works

**The account comes before the school.** [`UserAccount`](../../models/identity/UserAccount.java) no
longer extends `SchoolBase` (changed 2026-11-30): `schoolId`, `personType` and `personDocsId` are
empty after sign-up and filled in by school setup. Email and phone are **unique across the
platform**, so sign-in needs no school — the email alone finds the person. The cost: one person
cannot use the same email at two schools.

**Two cookies, both `HttpOnly`** (scripts on the page cannot read them), `SameSite=Lax`, and
`Secure` in production (HTTPS only):

| Cookie | Holds | Lives | Why |
|---|---|---|---|
| `idtoken` | The signed token every endpoint already reads — `accountDocsId`, `sessionDocsId`, and once the school is set up, `schoolId` and `staffDocsId` | **15 minutes** | Short, so a stolen copy stops working quickly. Signed by the existing [`IdTokenCookie`](../../common/current/IdTokenCookie.java). |
| `refreshtoken` | A long random value; only its **hash** is saved, on the [`AuthSession`](../../models/identity/AuthSession.java) | **30 days** | Keeps the person signed in. Swapped for a new one on every refresh. Sent only to `/auth/*`. |

A person signed in **before** setting up their school has a token with no `schoolId`, so every
`/schools/**` endpoint refuses them (`TENANT_NOT_RESOLVED`, as today) — only `/auth/*` and school
setup work. That is the "no access until the school is set up" rule, and it needs no new code.

**Passwords** are stored with BCrypt (the free `spring-security-crypto` library), never as text. At
least 8 characters. **Five wrong passwords lock the account for 15 minutes.**

**Codes** are 6 random digits, saved only as a hash on the account (`oneTimeCodeHash`, with what it
is for, when it runs out and how many wrong tries it has had). Email and password-reset codes last
**15 minutes**; invite codes **7 days**. **Five wrong tries and the code stops working.** A new code
replaces the old one; asking again within a minute is refused.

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
| <a id="t5"></a>#5 | `GET /auth/me` | Who am I — name, email, school (or none), roles, and **`needsSchoolSetup`**, which tells the app to show the setup screen. | Signed in |
| <a id="t6"></a>#6 | `POST /auth/sign-out` | **Sign out** — ends this device's session, clears both cookies. | Signed in |
| <a id="t7"></a>#7 | `POST /auth/refresh` | A new `idtoken` and `refreshtoken`. The app calls it quietly every 15 minutes. | A signed-in device |
| <a id="t8"></a>#8 | `POST /auth/school-setup` | **Set up my school** — the school's details and the owner's own. Makes the school, its roles, a trial, the owner's Staff record, and links the account. A new `idtoken` with the `schoolId`. | Signed in, no school yet |
| <a id="t9"></a>#9 | `POST /auth/forgot-password` | Email a reset code. **Always the same answer**, whether or not the email has an account. | Anyone |
| <a id="t10"></a>#10 | `POST /auth/reset-password` | The code and a new password. Every device signed out, then signed in here. | Anyone with a code |
| <a id="t11"></a>#11 | `POST /auth/change-password` | Current password and a new one. Every **other** device signed out. | Signed in |
| <a id="t12"></a>#12 | `POST /schools/current/staff/{staffId}/user-account` | **Invite a staff member** — their roles. An `INVITED` login and a 7-day code, emailed if they have an email and shown once to the admin. | School admin |
| <a id="t13"></a>#13 | `POST /auth/accept-invite` | The invite code and a new password. `INVITED` → `ACTIVE`, and signed in. | Anyone with a code |
| <a id="t14"></a>#14 | `POST /schools/current/user-accounts/{accountId}/reset-password` | **The admin resets someone's password** — back to `INVITED` with a new code. For people with no email. | School admin |
| <a id="t15"></a>#15 | `GET /schools/current/user-accounts?status=&roleKey=` | Who has a login, their roles and status. | School admin |
| <a id="t16"></a>#16 | `POST /schools/current/user-accounts/{accountId}/disable` and `/enable` | Stop someone signing in — they left the school. Every device signed out. | School admin |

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
             "schoolId": null, "schoolName": null, "subdomain": null, "staffDocsId": null,
             "roleKeys": [], "needsSchoolSetup": true, "mustChangePassword": false }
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
#10 POST /auth/reset-password    { "emailAddress": "…", "code": "…", "newPassword": "…" }
#11 POST /auth/change-password   { "currentPassword": "…", "newPassword": "…" }

#12 POST /schools/current/staff/{staffId}/user-account   { "roleKeys": ["TEACHER"] }
    // the email and phone come from the Staff record
    -> 200 { "userAccountDocsId", "inviteCode": "482913", "inviteExpiresAt", "emailed": true }
#13 POST /auth/accept-invite     { "login": "…", "code": "…", "newPassword": "…" }
#14 POST /schools/current/user-accounts/{id}/reset-password   { "version": n }   -> a new invite code
```

## When it is refused

| Status | Code | When |
|---|---|---|
| 401 | `INVALID_CREDENTIALS` | Unknown email/phone, or wrong password. **One message for both**, so nobody can test which emails exist. |
| 403 | `EMAIL_NOT_VERIFIED` | Sign-in before the sign-up code was entered. The message says to enter it, or ask for a new one. |
| 409 | `ACCOUNT_LOCKED` | Five wrong passwords. The message says when it opens again. |
| 403 | `ACCOUNT_NOT_ACTIVE` | `INVITED` (accept the invite first), `SUSPENDED` or `DISABLED`. |
| 409 | `LOGIN_TAKEN` | Sign-up or invite with an email or phone that another account already uses. |
| 400 | `CODE_INVALID` | Wrong, used, expired, made for something else, or out of tries. **One message for all of them.** |
| 429 | `CODE_REQUESTED_TOO_OFTEN` | A new code asked for within a minute of the last one. |
| 400 | `PASSWORD_TOO_WEAK` | Under 8 characters, or the same as the email or phone. |
| 409 | `SCHOOL_ALREADY_SET_UP` | School setup by an account that already has a school. |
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
| **4** | **Staff join by invite**, and the admin manages logins | #12, #13, #14, #15, #16 |
| **5** | **Every school endpoint needs a sign-in** — the guard switched on, `/local-user` dev-only, the API tester's Sign in screen moved to #4 | the filter |
| **6** | **Your own platform sign-in**, so `/platform/**` is protected too — one owner, credentials from server settings | `POST /platform/auth/sign-in` |

The guard (phase 5) comes after 1–4 on purpose: switching it on first would lock everybody out of the
API tester before there is a way back in.

**Permissions by role** (may a teacher publish report cards?) are **not** in this plan. They come
after phase 6, reading the `roles` document that school setup writes.

# Model changes — made 2026-11-30

| Where | Change |
|---|---|
| [`UserAccount`](../../models/identity/UserAccount.java) | Extends `AuditedDocument`, not `SchoolBase`. `schoolId` optional. `fullName` added. `personType` and `personDocsId` optional. `emailVerifiedAt` added. `oneTimeCodeHash`, `oneTimeCodePurpose`, `oneTimeCodeExpiresAt`, `oneTimeCodeAttempts` added. Email and phone unique **across the platform**. |
| [`AuthSession`](../../models/identity/AuthSession.java) | Extends `AuditedDocument`, not `SchoolBase`; `schoolId` optional. |
| [`UserAccountStatus`](../../models/identity/enums/UserAccountStatus.java) | `PENDING_VERIFICATION` added — signed up, code not yet entered. |
| [`OneTimeCodePurpose`](../../models/identity/enums/OneTimeCodePurpose.java) | New: `VERIFY_EMAIL`, `RESET_PASSWORD`, `INVITE`. |

Both collections were empty when this was changed, so nothing had to be moved.

# New server settings

| Setting | Development | Production |
|---|---|---|
| `app.mail.enabled` | `false` — codes go to the server log | `true` |
| `spring.mail.host` / `port` / `username` / `password` | — | The free sending service's SMTP details (Brevo: `smtp-relay.brevo.com`, 587) |
| `app.mail.from` | — | e.g. `no-reply@<your-domain>` |
| `app.signup.trial-plan-code` | a plan you made | **The plan new schools trial on** |
| `app.signup.trial-days` | `30` | `30` |
| `app.local-user.jwt-secret` | the built-in one (logs a warning) | **A long random value — required.** Phase 5 refuses to start in production without it, because the built-in one would let anyone forge a sign-in. |

# To settle before building

1. **15 minutes / 30 days** for the two cookies — fine for shared office computers?
2. **The trial plan.** Setup needs a plan to start the trial on. The plan says: you create a normal
   plan (`POST /platform/plans/drafts`, then publish it), and put its code in `app.signup.trial-plan-code`. Until that is
   set, setup is refused with `TRIAL_PLAN_NOT_SET` rather than making a school nobody can use.
3. **Is the school live straight after setup?** The plan says **yes** — setup also takes the school
   to `ACTIVE`, so gate 1 lets the owner work at once. The alternative is you approving each school.
4. **Lock for 15 minutes after 5 wrong passwords** — or longer?
5. **Sign-up needs an email** (the code goes there), and the phone is optional. Invited staff may have
   only a phone — they sign in with it, and the admin resets their password.
