# identity — who can sign in, and what they may do

These models answer two questions the rest of the system keeps asking and could
not answer before:

1. **Who is this?** Somebody signed in. Which staff member, parent or student are
   they?
2. **May they do this?** They are trying to approve a concession. Are they
   allowed?

Every other package already assumes this exists. `ConcessionRequest` says
*"links to the staff identity that decided it"*. `FeeInvoice` has
`voidedByDocsId`. `AidApplication` has `verifiedByDocsId` and `decidedByDocsId`.
None of those had anything to point at until now.

## Relationship overview

```text
UserAccount   (the login — one per person, for the whole platform)
        |
        +--> SchoolMembership[]   (who they are in one school — none right after sign-up)
        |         |
        |         +--> personType + personDocsId --> Staff / Guardian / Student
        |         |
        |         +--> roleKeys[]  ---------------> Role  (one document per school)
        |                                            +--> roles[]  RoleDefinition
        |                                                  roleKey + name + permissions
        |                                            +--> RolePermission[]
        |                                                  module + actions + scope
        |
        +--> AuthSession[]   one per signed-in device, with one membership open in it
        |
        +--> OneTimeCode[]   codes waiting to be used, one per purpose
```

## The collections

| Collection | Purpose |
|---|---|
| `user_accounts` | One person's login: name, email, phone, password. Says nothing about any school. |
| `school_memberships` | Who that person is in one school, and the roles they hold there. Always points at a Staff, Guardian or Student. |
| `roles` | **One document per school**, holding every named job that school has and everything somebody doing it may do. |
| `auth_sessions` | One person signed in on one device. |
| `one_time_codes` | A 6-digit code waiting to be used: prove an email, reset a password, accept an invite. |

`RoleDefinition` and `RolePermission` are both embedded in `Role` and have no collection of
their own.

**One document per school, restructured 2026-09-05.** Each role was its own document until
then. The role fields did not change; they moved into a `roles` array on a single document per
school, which the unique index on `schoolId` enforces.

**An embedded role has no `_id`, so memberships hold `roleKeys`, not ids.** `roleKey` is unique per
school, and it reads in a database shell where an ObjectId does not.

## How a permission check works

Somebody clicks "Approve" on a concession request:

```text
1. Read the session          -> which UserAccount, and which SchoolMembership?
2. Are both ACTIVE?          -> no: stop
3. Load the school's roles document, and take the entries
      whose roleKey is in membership.roleKeys
4. Add all their RolePermission lines together
5. Is there a line for FEES_CONCESSIONS containing APPROVE?
      no: stop
6. Read that line's DataScope and narrow the query
      SCHOOL   -> any request in the school
      ASSIGNED -> only their assigned classes
      OWN      -> only their own records
7. Finally, the rule the concession model already states:
      the approver must not be the person who raised it
```

Step 5 is the whole reason `APPROVE` is a separate action from `CREATE` and
`EDIT`. A fee desk clerk gets `CREATE` on `FEES_CONCESSIONS`; the principal gets
`APPROVE`. Neither can do the whole thing alone, which is what every
maker-checker javadoc in `finance` has been promising.

## Three decisions worth knowing

**Role is a collection, not an enum.** The old sketch, since deleted, made it a
fixed list — SUPER_ADMIN, PRINCIPAL, ACCOUNTANT and so on. Schools do not agree on
their own job titles. One has a Vice Principal, another has a Headmistress and a
Fee Desk Clerk, a third wants a Warden who sees hostel students only. A fixed
list forces all of them into the same few names. `systemManaged` protects the
roles the platform ships with, so a school cannot delete its way out of having an
administrator.

**Roles are a plain list of keys on the membership, not their own collection of grant
records.** A separate `user_role_assignments` collection was designed and then
dropped on purpose. The list keeps a permission check to one read of the membership
and one of the school's roles document, and the membership alone says everything
about what somebody may do in that school.

**Adding a role needs a guarded `$push`, because no index can protect an array.** The old unique
index on `schoolId + roleKey` is gone and cannot be replaced — Mongo de-duplicates the identical
keys one document generates. The condition lives in the query instead:
`{ schoolId: X, "roles.roleKey": { $ne: K } }`. Editing one role uses the positional operator,
never `save()`, which would enter the document's `@Version` optimistic locking and make two
admins editing two different roles collide. `RoleRepositoryCustom` owns both.

What that gives up is a per-role history. `updatedByDocsId` on the membership still
says who last changed it, but not who added one particular role, when, or why. A
role also cannot end on a date by itself, so "acting head for two weeks" has to be
taken away by hand. If either of those turns out to matter, the answer is to bring
the assignment collection back rather than to grow this list into embedded
objects.

**Fees are four modules, not one.** `FEES_BILLING`, `FEES_PAYMENTS`,
`FEES_CONCESSIONS`, `FEES_AID`. A single FINANCE module could not express "may
raise bills and take money, but may not allow a discount", which is the most
common split a school actually asks for.

## Secrets

Three fields hold a one-way hash and nothing else:

- `UserAccount.passwordHash` — made with a slow algorithm such as bcrypt or
  argon2. The real password is never saved, never logged, never sent back out,
  not even to an administrator. Getting somebody back in means resetting it, not
  reading it.
- `AuthSession.refreshTokenHash` — a stolen copy of this collection cannot be
  used to sign in as anybody.
- `OneTimeCode.codeHash` — made with a secret kept on the server (HMAC-SHA256). A
  6-digit code has only a million possible values, so a plain hash could be undone
  in a moment by trying them all.

Same reasoning in all three places: keep enough to check a value somebody hands us,
and not enough to produce it ourselves. `BankAccount` does the same thing with
account numbers.

`AuthSession.refreshTokenHash` is unique **without** `schoolId`, unlike almost
every other index in `models`. A token has to be unique everywhere, not just
inside one school.

## Not tied to an academic year

None of these is tied to an academic year. `Role` and `SchoolMembership` sit on `SchoolBase`.
`UserAccount`, `AuthSession` and `OneTimeCode` sit on `AuditedDocument`, because they can exist before
the person has a school. A teacher signing in during April 2027 uses the same
account they used in 2026. Making accounts academic-year-scoped would force every
person in the school to be re-created each April, which is the same reason
`UpiMandate` stayed off the academic year.

## Deliberately left out

- **Two-factor devices.** `UserAccount.twoFactorRequired` is a flag with nothing
  behind it yet. Modelling passkeys, authenticator apps and recovery codes is a
  package of its own, and it should be designed when 2FA is actually built rather
  than guessed at now.
- **Sign in with Google / Microsoft.** Needs a place to store which outside
  account is linked to which login. Not built, because no school has asked yet.
- **Access reviews.** Periodically asking a head to confirm their staff still
  need their access. This is a compliance feature for large organisations and
  would be noise in a school.
- **Support engineer access.** Letting the platform's own staff into a school's
  data for a support ticket, with approval and a time limit. Real, but it belongs
  with the platform side in `plans`, not here.

## One login, many schools

Changed on 2026-12-17. The school, the person and the roles used to be fields on `UserAccount`, so
one login could be one person in one school. They are now in `SchoolMembership`, which makes these
possible with one email and one password:

| Who | Memberships |
|---|---|
| A teacher whose own child studies at the school | one `STAFF`, one `GUARDIAN`, same school |
| A parent with children at two schools | one `GUARDIAN` in each |
| An owner with two schools | one `STAFF` in each |
| A teacher who moved to another school | the old one `ENDED`, a new one `ACTIVE` |

**One membership is open at a time.** The session says which. A teacher looking at their own child as
a parent does not have their teacher permissions while doing it.

### Known limits

- **One phone number is one login.** Two parents sharing one phone cannot both sign in with it; one
  of them uses an email.
- **The platform's own staff are not modelled here.** They belong with the platform side.

## What this replaces

An earlier design, deleted on 2026-08-21: `User`, `Role`, `RolePermission`,
`RolePermissionMapping`, `AccessLevel`, `AppModule`.

| Old | New | Why |
|---|---|---|
| `User.role` (one enum value) | `SchoolMembership.roleKeys[]` | one person can be both a teacher and a hostel warden |
| `Role` (fixed enum) | `Role` collection, one document per school | schools name their own jobs |
| `AccessLevel` (NONE/VIEW/OWN/FULL) | `PermissionAction` + `DataScope` | VIEW/OWN/FULL mixed "what may I do" with "how much may I see", and could not express APPROVE at all |
| `RolePermissionMapping` (role → permissions) | `Role.roles[].permissions[]` | the permissions belong to the role; a second collection added a join for nothing |
| `User.referenceDocsId` (untyped) | `personType` + `personDocsId` | the old field was a bare id with a comment saying it might be a staff, student, parent or driver |
| nothing | `AuthSession` | there was no way to sign somebody out |

## Rules the services must enforce

The models carry only structural constraints. Everything below lives in the
service and DTO layer.

**Accounts**

1. At least one of `normalizedEmail` and `normalizedPhone` must be present.
2. Email is lower-cased and trimmed, phone is put into international form, before
   either is saved or looked up.
3. A password is checked against the password rules before hashing, and
   the plain value never leaves the method that hashes it.
4. `failedLoginCount` goes back to zero on any successful sign-in.

**Memberships**

5. The person named by `personType` and `personDocsId` must exist in the same
   school.
6. The last membership able to manage user access for a school may not be
   suspended, ended, or have that role taken away.
7. **A school changes its own memberships only, never the account.** It cannot
   suspend a login, change its email, or choose its password. Otherwise one
   school's administrator could get into another school.
8. **A code is shown to an administrator only when the account has no email and no
   membership in another school.** In every other case it goes to the person's email.

**Roles**

9. Every key in `roleKeys` must name a role in the same school that is
   `active` at the time it is added.
10. Nobody adds a role to their own membership.
11. A `systemManaged` role is never edited or deleted.
12. A role still named by any membership's `roleKeys` is never deleted.
13. A role's permission list must not have two lines for the same module.
14. Where two of a person's roles say different things about one module, the
    wider one wins. Roles only ever add permissions; nothing takes one away.

**The account owner**

- `accountOwner` is `true` only on the membership made by school setup (identity #8): the person who
  set up the school and is its account holder. It is never set by any other endpoint. Their Staff
  record carries the same `accountOwner` = `true`; moving ownership must change both together.
- That membership is never suspended or ended, never loses `SCHOOL_ADMIN`, and its Staff record is
  never deleted or ended: `409 ACCOUNT_OWNER_PROTECTED`. Moving ownership to somebody else is a
  separate endpoint, not built yet.
- `personType` stays `STAFF`. It names the collection `personDocsId` is in, not a rank, so there is
  no `ACCOUNT_OWNER` or `PLATFORM_ADMIN` person type. A platform user belongs to no school.

**Platform users**

- `UserAccount.platformUser` = `true` lets a login use `/platform/**` (plans, schools,
  subscriptions); `platformUserSince` says when. Everybody else gets `403 NOT_PLATFORM_USER`. There can
  be any number of platform users, and they sign in like everybody else.
- It is never read from a request body. The first platform user is set by hand in the database; later
  ones only by a platform user, through identity #19, which makes a NEW account (PENDING_VERIFICATION,
  `mustChangePassword` = true), emails it the admin's password and a code, and records who did it in
  `platformUserAddedByDocsId`. Sign-up cannot take over such an account before it is verified. Identity #22 sends
  the invite again with a new password while it is still waiting.
- Identity #21 takes it away again and clears both dates. The account stays. There must always be one
  other ACTIVE platform user left (`409 LAST_PLATFORM_USER`).
- It gives no access to any school: that still needs a membership.

**Sessions**

15. Changing a password ends every session on every device, except that changing it while signed in
    (identity #11) keeps the device that changed it.
16. A session that started before `UserAccount.passwordChangedAt` is treated as
    closed, whatever its own `expiresAt` says.
17. Suspending or closing an account ends all its sessions. Suspending or ending a
    membership ends the sessions that have it open.
18. `schoolId` comes from the session, never from the request body, and every
    query includes it.

**Codes**

19. A code is refused once `expiresAt` has passed or it has had five wrong tries.
20. A new code is refused within a minute of the last, or after five in an hour. Every
    new code gives five more guesses, so without this limit a code could be guessed.
21. A reset code is made only for an `ACTIVE` account. An `INVITED` one accepts its
    invite instead.
