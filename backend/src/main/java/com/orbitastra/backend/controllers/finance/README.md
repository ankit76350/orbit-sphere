# controllers/finance — API plan

**Plan written on 2026-12-30. Building started on 2027-01-01: #1 to #7 are built (the fee heads; a fee structure draft, the year's list and one plan in full); the rest are planned.** The
field-by-field detail of each built endpoint is at the [end of this page](#what-every-api-touches-field-by-field).

School fees: what a school charges, the bills it sends to each student, and the money it takes at the
counter. Mirrors [`models/finance`](../../models/finance/README.md), but phase 1 uses only part of it:
[`fee_heads`](../../models/finance/config/FeeHead.java),
[`fee_structures`](../../models/finance/config/FeeStructure.java),
[`fee_invoices`](../../models/finance/billing/FeeInvoice.java),
[`fee_payments`](../../models/finance/billing/FeePayment.java) and
[`payment_allocations`](../../models/finance/billing/PaymentAllocation.java).

This is **not** the platform's own billing of schools. That lives in [`plans`](../plans/README.md).

---

## How it works, in plain words

1. **Fee heads**: the list of things the school can charge for: Tuition, Transport, Exam fee, Library fine.
   Set up once, and used every year.
2. **Fee structure**: what one class pays in one year, and when. For example, "Class 5, 2026-2027:
   Tuition 2,500 a month, Exam fee 1,000 a term, in 4 parts due 10 April, 10 July, 10 October and
   10 January". It starts as a draft and has to be switched on before it can make bills.
3. **Bills (invoices)**: one bill per student per part. The office presses "Make bills for part 1" on a
   structure, and every child placed in that class gets their bill. A one-off bill (a fine, a lost
   ID card) can also be made for one child.
4. **Payments**: the office records money a parent paid at the counter (cash, cheque, UPI or bank
   transfer). The payment gets a receipt number and is put against one or more of that child's
   bills, the oldest first unless the office picks the bills itself.
5. **What a child owes**: every bill and payment for one child, with the amount still due.

```text
fee_heads ──> fee_structures (lines + parts) ──> fee_invoices (one per child per part)
                                                       ^
                                       payment_allocations
                                                       |
                                                fee_payments (receipt)
```

## What phase 1 leaves out, on purpose

| Left out | Why | Model already there |
|---|---|---|
| Discounts and concessions | Needs its own approval flow; a school can make a smaller one-off bill meanwhile | [`ConcessionPolicy`](../../models/finance/config/ConcessionPolicy.java), [`ConcessionRequest`](../../models/finance/config/ConcessionRequest.java) |
| Scholarships | Same | [`AidProgramme`](../../models/finance/aid/AidProgramme.java), [`AidApplication`](../../models/finance/aid/AidApplication.java), [`AidAward`](../../models/finance/aid/AidAward.java) |
| Refunds | Rare in the first months; a payment can be reversed if it was a mistake | [`RefundTransaction`](../../models/finance/billing/RefundTransaction.java) |
| Online payment (Razorpay and others), UPI AutoPay | Needs a gateway account, webhooks and settlement | [`PaymentGateway`](../../models/finance/gateway/PaymentGateway.java), [`UpiMandate`](../../models/finance/gateway/UpiMandate.java), [`SettlementBatch`](../../models/finance/gateway/SettlementBatch.java) |
| Wallet / advance balance | Extra money stays on the payment as "not yet used" instead | [`StoredValueAccount`](../../models/finance/wallet/StoredValueAccount.java) |
| Late fees added on their own | Needs a nightly job; the office can make a one-off late-fee bill | [`FeeInstallment.lateFeeAmount`](../../models/finance/config/embedded/FeeInstallment.java) |
| Printed PDF bill and receipt | The screen can print the page for now | [`FeeInvoice.invoiceDocumentDocsId`](../../models/finance/billing/FeeInvoice.java), [`FeePayment.receiptDocumentDocsId`](../../models/finance/billing/FeePayment.java) |
| Approval of a fee structure by a second person | No permission checks in phase 1 ([phase-1-plan](../../../../../../../../../memory/product/phase-1-plan.md)) | [`FeeStructure.approvedByDocsId`](../../models/finance/config/FeeStructure.java) |

## Rules that hold everywhere

- **Money is never a decimal number with rounding errors.** Every amount is saved as `Decimal128`
  and kept to 2 places. The currency comes from the school (`INR`).
- **A bill is never changed after it is made.** A wrong bill is voided with a reason and a new one
  made. The bill keeps its own copy of the fee head's name and code, so renaming a head later never
  changes an old bill.
- **"Overdue" is worked out when reading, not saved.** A bill is overdue when its due date has
  passed and something is still owed. There is no nightly job in phase 1, so the saved status stays
  `ISSUED` or `PARTIALLY_PAID`, and lists show the word "Overdue" from the date.
- **Numbers come from [`NumberSequence`](../../models/institution/NumberSequence.java)**, per school: `INV/2026/000001` for bills, `PAY/…` for
  payments, `RCP/…` for receipts. Two schools can have the same number.
- **A fee head's code is never renamed** once a bill uses it.
- **`version` is required on every edit**, like the rest of the backend.

## Which gates run

| Gate | Asks | Runs on |
|---|---|---|
| **1** | Is the school ACTIVE | every write |
| **2** | Is the subscription usable | every write |
| **4** | Is the year the running one | writes under `/academic-years/{year}/…` |

**No gate runs on a read.** Every school endpoint also checks the sign-in and that the membership
is active (identity phase 5). **No role check** in phase 1: any active member can do all of it.

---

# The endpoints

All paths start with `/schools/current`. Anything unmarked does not exist yet.

## 1. Fee heads (the school's list of charges, not tied to a year)

| # | Method and endpoint | What it is for | Collections |
|---|---|---|---|
| <a id="t1"></a>#1 — **built** | [`POST /fee-heads`](#e1) | **Add a fee head**: code, name, category, how often, starting amount, tax, refundable, discount allowed. | [`fee_heads`](../../models/finance/config/FeeHead.java) |
| <a id="t2"></a>#2 — **built** | [`GET /fee-heads?category=&active=&search=&page=&size=&sort=`](#e2) | **The school's fee heads**, in `sortOrder`, one page at a time. | [`fee_heads`](../../models/finance/config/FeeHead.java) |
| <a id="t3"></a>#3 — **built** | [`GET /fee-heads/{feeHeadDocsId}`](#e3) | **One fee head.** | [`fee_heads`](../../models/finance/config/FeeHead.java) |
| <a id="t4"></a>#4 — **built** | [`PATCH /fee-heads/{feeHeadDocsId}`](#e4) | **Edit** the name, amount, tax and flags, or turn it off (`active: false`). The code never changes. | [`fee_heads`](../../models/finance/config/FeeHead.java) |

## 2. Fee structures (what one class pays in one year)

| # | Method and endpoint | What it is for | Collections |
|---|---|---|---|
| <a id="t5"></a>#5 — **built** | [`POST /academic-years/{year}/fee-structures`](#e5) | **Make a draft**: code, name, class (or every class), the lines (fee head and amount) and the parts (label, due date, share or fixed amount). | [`fee_structures`](../../models/finance/config/FeeStructure.java), reads [`fee_heads`](../../models/finance/config/FeeHead.java), [`school_classes`](../../models/academics/structure/SchoolClass.java), [`academic_terms`](../../models/academics/structure/AcademicTerm.java) |
| <a id="t6"></a>#6 — **built** | [`GET /academic-years/{year}/fee-structures?classDocsId=&status=&search=`](#e6) | **The year's structures**, by code, the newest of a code first. | [`fee_structures`](../../models/finance/config/FeeStructure.java) |
| <a id="t7"></a>#7 — **built** | [`GET /academic-years/{year}/fee-structures/{feeStructureDocsId}`](#e7) | **One structure**, with each line's fee head name and how many bills it has made per part. | [`fee_structures`](../../models/finance/config/FeeStructure.java), [`fee_heads`](../../models/finance/config/FeeHead.java), [`fee_invoices`](../../models/finance/billing/FeeInvoice.java) |
| <a id="t8"></a>#8 | `PATCH /academic-years/{year}/fee-structures/{feeStructureDocsId}` | **Edit a draft.** Lines and parts are sent whole and replace the old ones. Refused once it is switched on. | [`fee_structures`](../../models/finance/config/FeeStructure.java), reads [`fee_heads`](../../models/finance/config/FeeHead.java) |
| <a id="t9"></a>#9 | `POST /academic-years/{year}/fee-structures/{feeStructureDocsId}/activate` | **Switch it on**, so it can make bills. Checks the parts add up to the year's total (shares to 100%, or fixed amounts to the total) and every fee head is still active. If it is a new version, the old one becomes `SUPERSEDED` in the same step. | [`fee_structures`](../../models/finance/config/FeeStructure.java), reads [`fee_heads`](../../models/finance/config/FeeHead.java) |
| <a id="t10"></a>#10 | `POST /academic-years/{year}/fee-structures/{feeStructureDocsId}/new-version` | **Change the fees mid-year**: copies an active structure into a draft with version + 1 and a reason. Bills already made are never touched. | [`fee_structures`](../../models/finance/config/FeeStructure.java) |
| <a id="t11"></a>#11 | `POST /academic-years/{year}/fee-structures/{feeStructureDocsId}/retire` | **Stop using it.** No new bills; old bills stay. | [`fee_structures`](../../models/finance/config/FeeStructure.java) |

## 3. Bills (invoices)

| # | Method and endpoint | What it is for | Collections |
|---|---|---|---|
| <a id="t12"></a>#12 | `POST /academic-years/{year}/fee-structures/{feeStructureDocsId}/installments/{installmentNo}/generate` | **Make the bills for one part**: one bill for every child with an active placement in the structure's class (or only one section, or only the children named). A child who already has a bill for that part is skipped, so pressing it twice is safe. `"preview": true` answers who would be billed and the total, and saves nothing. | [`fee_invoices`](../../models/finance/billing/FeeInvoice.java), reads [`fee_structures`](../../models/finance/config/FeeStructure.java), [`student_academic_records`](../../models/student/StudentAcademicRecord.java), [`students`](../../models/student/Student.java) |
| <a id="t13"></a>#13 | `POST /academic-years/{year}/invoices` | **A one-off bill for one child**: a fine, a lost ID card, a late fee. Lines name a fee head and an amount. | [`fee_invoices`](../../models/finance/billing/FeeInvoice.java), reads [`fee_heads`](../../models/finance/config/FeeHead.java), [`students`](../../models/student/Student.java), [`student_academic_records`](../../models/student/StudentAcademicRecord.java) |
| <a id="t14"></a>#14 | `GET /academic-years/{year}/invoices?studentDocsId=&classDocsId=&sectionNo=&status=&overdue=&feeStructureDocsId=&installmentNo=&search=` | **The year's bills**, filtered and paged, with the total owed across the filter. | [`fee_invoices`](../../models/finance/billing/FeeInvoice.java) |
| <a id="t15"></a>#15 | `GET /invoices/{feeInvoiceDocsId}` | **One bill** in full: the lines, the child, the guardian it is addressed to, and every payment put against it. | [`fee_invoices`](../../models/finance/billing/FeeInvoice.java), [`students`](../../models/student/Student.java), [`guardians`](../../models/student/Guardian.java), [`payment_allocations`](../../models/finance/billing/PaymentAllocation.java), [`fee_payments`](../../models/finance/billing/FeePayment.java) |
| <a id="t16"></a>#16 | `POST /invoices/{feeInvoiceDocsId}/void` | **Cancel a wrong bill**, with a reason. Refused while any payment is put against it; reverse the payment first. Making that part's bill again then gets `generationSequence` + 1. | [`fee_invoices`](../../models/finance/billing/FeeInvoice.java), reads [`payment_allocations`](../../models/finance/billing/PaymentAllocation.java) |

## 4. Payments (money taken at the counter)

| # | Method and endpoint | What it is for | Collections |
|---|---|---|---|
| <a id="t17"></a>#17 | `POST /academic-years/{year}/payments` | **Record a payment** for one child: amount, how it was paid (cash, cheque, UPI, bank transfer, card), cheque details, who paid. Put against the bills the office picks, or the oldest unpaid first. Money left over stays on the payment as "not yet used". Gets a payment number and a receipt number. Each bill's paid and owed amounts and status are updated. | [`fee_payments`](../../models/finance/billing/FeePayment.java), [`payment_allocations`](../../models/finance/billing/PaymentAllocation.java), [`fee_invoices`](../../models/finance/billing/FeeInvoice.java), reads [`students`](../../models/student/Student.java) |
| <a id="t18"></a>#18 | `GET /academic-years/{year}/payments?studentDocsId=&paymentMode=&status=&from=&to=` | **The year's payments**, newest first, with the total collected across the filter. A day's collection is `from` = `to` = that day. | [`fee_payments`](../../models/finance/billing/FeePayment.java) |
| <a id="t19"></a>#19 | `GET /payments/{feePaymentDocsId}` | **One payment, as a receipt**: the payment, the child, and each bill it paid. | [`fee_payments`](../../models/finance/billing/FeePayment.java), [`students`](../../models/student/Student.java), [`payment_allocations`](../../models/finance/billing/PaymentAllocation.java), [`fee_invoices`](../../models/finance/billing/FeeInvoice.java) |
| <a id="t20"></a>#20 | `POST /payments/{feePaymentDocsId}/reverse` | **Undo a payment**: a bounced cheque or one typed by mistake, with a reason. Its allocations are reversed and each bill owes that money again. | [`fee_payments`](../../models/finance/billing/FeePayment.java), [`payment_allocations`](../../models/finance/billing/PaymentAllocation.java), [`fee_invoices`](../../models/finance/billing/FeeInvoice.java) |
| <a id="t21"></a>#21 | `POST /payments/{feePaymentDocsId}/allocate` | **Use the money left over** on a payment against a bill made later. | [`fee_payments`](../../models/finance/billing/FeePayment.java), [`payment_allocations`](../../models/finance/billing/PaymentAllocation.java), [`fee_invoices`](../../models/finance/billing/FeeInvoice.java) |

## 5. What is owed

| # | Method and endpoint | What it is for | Collections |
|---|---|---|---|
| <a id="t22"></a>#22 | `GET /students/{studentDocsId}/fee-statement?academicYear=` | **One child's fees**: every bill and payment in the year, oldest first, with total billed, paid and still owed. | [`students`](../../models/student/Student.java), [`fee_invoices`](../../models/finance/billing/FeeInvoice.java), [`fee_payments`](../../models/finance/billing/FeePayment.java) |
| <a id="t23"></a>#23 | `GET /academic-years/{year}/fee-dues?classDocsId=&sectionNo=` | **Who still owes**: billed, collected and owed per class and section, and the children who owe, the most overdue first. | [`fee_invoices`](../../models/finance/billing/FeeInvoice.java), [`students`](../../models/student/Student.java) |

---

<a id="build-order"></a>
# Build order

| Phase | What it gives you | Endpoints |
|---|---|---|
| **1** | The school's list of charges | #1, #2, #3, #4 |
| **2** | A class's fees for the year, switched on | #5, #6, #7, #8, #9 |
| **3** | Bills for every child, and one-off bills | #12, #13, #14, #15 |
| **4** | Money taken at the counter, with a receipt | #17, #18, #19 |
| **5** | What a child owes, and who still owes | #22, #23 |
| **6** | Fixing mistakes, and fees changed mid-year | #16, #20, #21, #10, #11 |

Each phase gets its tester cases, its Postman requests and a test on the scratch database before
the next one starts.

---

# Open questions for the owner

1. **Bills straight to "issued", or a draft first?** Recommended: straight to `ISSUED`, with the
   `preview` on #12 to check before making them. A draft step means a second button for every run.
2. **Who a bill is addressed to.** Recommended: the child's primary contact guardian at the moment
   the bill is made.
3. **Part amounts.** When a part uses a share (25%) and the money does not divide evenly, the last
   part takes the leftover paise, so the parts always add up to the year's total exactly.
4. **Tax.** Recommended: support it as the fee head says (`taxable`, `taxRatePercent`), added on
   top of the line. Most school fees have none, so it is usually 0.

---

# What every API touches, field by field

<a id="e1"></a>
**[#1](#t1) · `POST /schools/current/fee-heads`** — built 2027-01-01

- [`auth_sessions`](../../models/identity/AuthSession.java), [`school_memberships`](../../models/identity/SchoolMembership.java), [`schools`](../../models/core/School.java), [`school_subscriptions`](../../models/plans/SchoolSubscription.java) — *reads*: the sign-in, the membership and the school, for gates 1 and 2
- [`fee_heads`](../../models/finance/config/FeeHead.java) — *reads*: whether the code is already used in this school
- [`fee_heads`](../../models/finance/config/FeeHead.java) — *insert*: `schoolId`, `headCode` tidied, `name`, `description`, `category`, `frequency`, `defaultAmount`, `currencyCode`, `taxable`, `taxRatePercent`, `refundable`, `concessionAllowed`, `maximumConcessionPerYear`, `lateFeeApplicable`, `sortOrder`, `active` = true

### Request and response

<table>
<tr><th align="left">Request body</th><th align="left">Response body</th></tr>
<tr valign="top">
<td><pre>
Cookie:  idtoken=…   the school comes from
         this, never from the URL

{
  "headCode": "TUITION",           // REQUIRED, max 40
                                   // letters, digits, _
  "name": "Tuition Fee",           // REQUIRED, max 120
  "description": "Monthly teaching fee.",
                                   // optional, max 500
  "category": "TUITION",           // REQUIRED, FeeCategory
  "frequency": "MONTHLY",          // REQUIRED, FeeFrequency
  "defaultAmount": 2500,           // optional, >= 0, 2 places
  "currencyCode": "INR",           // optional, INR if left out
  "taxable": false,                // optional, false if left out
  "taxRatePercent": 18,            // needed when taxable, 0 to 100
  "refundable": false,             // optional, false if left out
  "concessionAllowed": true,       // optional, true if left out
  "maximumConcessionPerYear": 20000,
                                   // optional, >= 0, 2 places
  "lateFeeApplicable": true,       // optional, true if left out
  "sortOrder": 10                  // optional, >= 0, 0 if left out
}
</pre></td>
<td><pre>
201 Created — FeeHeadResponse
Location: /schools/current/fee-heads/{id}

{
  "feeHeadDocsId": "6956e4a1c2d3e4f5a6b7c8d9",
  "headCode": "TUITION",
  "name": "Tuition Fee",
  "description": "Monthly teaching fee.",
  "category": "TUITION",
  "frequency": "MONTHLY",
  "defaultAmount": 2500.00,
  "currencyCode": "INR",
  "taxable": false,
  "refundable": false,
  "concessionAllowed": true,
  "maximumConcessionPerYear": 20000.00,
  "lateFeeApplicable": true,
  "sortOrder": 10,
  "active": true,
  "version": 0,
  "createdAt": "2027-01-01T06:30:00Z",
  "updatedAt": "2027-01-01T06:30:00Z",
  "nextStep": "Fee head TUITION is ready to use.
    Next, put it on a class's fee structure for
    the year (#5) with the amount that class pays."
}

400 VALIDATION_FAILED      — a required field missing,
                             an amount below 0 or with
                             3 decimal places, a rate
                             above 100
400 INVALID_VALUE          — a category, frequency or
                             currency that does not exist
400 FEE_HEAD_CODE_INVALID  — a space or symbol in the code
400 TAX_RATE_REQUIRED      — taxable with no rate
403 SCHOOL_NOT_ACTIVE      — gate 1
409 SUBSCRIPTION_NOT_USABLE — gate 2
409 FEE_HEAD_CODE_TAKEN    — the code is used here already
</pre></td>
</tr>
</table>

**Every field on the request**

| Field | Required | What it accepts, and what its absence means |
|---|---|---|
| `headCode` | **yes** | The school's own key, unique in the school. Trimmed and put in capitals, so `tuition` and `TUITION` are one code. Only letters, digits and underscores → otherwise `400 FEE_HEAD_CODE_INVALID`. Never renamed once a bill uses it (#4). |
| `name` | **yes** | What staff and parents read. Can be reworded any time; every bill keeps its own copy. |
| `description` | no | A note for staff saying when this charge is used. Blank is stored as nothing. |
| `category` | **yes** | One of [FeeCategory](../../models/finance/enums/FeeCategory.java): `TUITION`, `ADMISSION`, `EXAMINATION`, `TRANSPORT`, `HOSTEL`, `MESS`, `LIBRARY`, `LABORATORY`, `ACTIVITY`, `MATERIAL`, `DEPOSIT`, `LATE_FEE`, `FINE`, `OTHER`. For reports; a school cannot add one. |
| `frequency` | **yes** | One of [FeeFrequency](../../models/finance/enums/FeeFrequency.java): `ONE_TIME`, `MONTHLY`, `BI_MONTHLY`, `QUARTERLY`, `HALF_YEARLY`, `ANNUAL`, `ON_DEMAND`. A fee structure can change it for one class. |
| `defaultAmount` | no | A starting amount, 0 or more, at most two decimal places; stored with two. Left out means none: the fee structure says the amount. |
| `currencyCode` | no | One of [CurrencyCode](../../models/common/enums/CurrencyCode.java). Left out means `INR`. |
| `taxable` | no | Left out means `false`. When `true`, `taxRatePercent` is required → otherwise `400 TAX_RATE_REQUIRED`. |
| `taxRatePercent` | when taxable | 0 to 100, at most two decimal places. With `taxable` false it is **dropped**, so the two never disagree. |
| `refundable` | no | Left out means `false`. |
| `concessionAllowed` | no | Left out means `true`. |
| `maximumConcessionPerYear` | no | 0 or more, two places. With `concessionAllowed` false it is **dropped**. Left out means no limit. |
| `lateFeeApplicable` | no | Left out means `true`. |
| `sortOrder` | no | 0 or more. Left out means 0. A smaller number comes first in lists and on a bill. |

**Ignored if sent:** `active` (a new head starts switched on; #4 switches it off), `schoolId` and `version` (the school comes from the sign-in; a new row is version 0).

**Gates 1 and 2**, as every write in this module. No gate 4: a fee head is not tied to a year. **No role check** in phase 1.

**The code check is the enforcement.** `school_fee_head_code_uniq` is declared on the model but built on demand ([indexes are built on demand](../../../../../../../../../memory/backend/mongo-indexes-built-on-demand.md)), so a database that has never synced has no such rule of its own; where it is built, the check turns a duplicate-key 500 into `409 FEE_HEAD_CODE_TAKEN`.

**Tests.** 12 cases were run on 2027-01-01 against a copy of the app on a scratch database (dropped
afterwards; the real counts were the same before and after): tuition every month, the four required
fields only, a taxable transport fee (5.00 stored as Decimal128), a fine with no concession (the limit
sent dropped), a tax rate without tax (dropped), `active` and `schoolId` in the body (ignored), the same
code in small letters with spaces (409), a space in the code (400), taxable with no rate (400), a
negative amount with a three-place rate (400, both fields named), a category that does not exist (400
naming the value), and nothing required sent (400 naming the four). There are no automated tests.

<a id="e2"></a>
**[#2](#t2) · `GET /schools/current/fee-heads`** — built 2027-01-01

- [`auth_sessions`](../../models/identity/AuthSession.java), [`school_memberships`](../../models/identity/SchoolMembership.java), [`schools`](../../models/core/School.java) — *reads*: the sign-in, the membership and the school
- [`fee_heads`](../../models/finance/config/FeeHead.java) — *reads*: one page of this school's heads, filtered and ordered in the database

### Request and response

<table>
<tr><th align="left">Request</th><th align="left">Response body</th></tr>
<tr valign="top">
<td><pre>
Cookie:  idtoken=…

GET /schools/current/fee-heads
      ?category=TUITION      // optional, FeeCategory
      &active=true           // optional, true or false
      &search=tui            // optional, in the name or code
      &page=0&size=20        // optional, size at most 100
      &sort=name,desc        // optional, see below
</pre></td>
<td><pre>
200 OK — PageResponse of FeeHeadResponse

{
  "content": [ { …the row, as #1 answers it,
                 without nextStep… } ],
  "page": 0,
  "size": 20,
  "totalElements": 6,
  "totalPages": 1
}

400 VALIDATION_FAILED    — fieldErrors names the parameter:
                           a category that does not exist
                           (the sentence lists the fourteen),
                           or active not true/false
400 INVALID_SORT_FIELD   — a sort field not in the list
400 INVALID_PAGE_SIZE    — size above 100 or below 1
</pre></td>
</tr>
</table>

**Every query parameter**

| Parameter | What it accepts, and what its absence means |
|---|---|
| `category` | One of [FeeCategory](../../models/finance/enums/FeeCategory.java), any case. Absent returns every category. Anything else → `400 VALIDATION_FAILED` with `fieldErrors.category` listing the fourteen. |
| `active` | `true` for heads in use, `false` for heads switched off. Absent returns both. Anything else → `400 VALIDATION_FAILED` with `fieldErrors.active`. |
| `search` | Ignoring case, anywhere in the name or the code. Blank is absent. |
| `page`, `size` | Page 0 first; size 20 unless given, at most 100. |
| `sort` | `sortOrder` (the default), `name`, `headCode`, `category`, `createdAt` or `updatedAt`, with `,desc` to reverse. The name breaks every tie. |

**The order is the order of a bill**: `sortOrder` first, so tuition can sit above a small fine, then the name. **No gate runs**: a suspended or unpaid school can still see its own list. The page shape is the same `PageResponse` every list in the backend answers.

**Tests.** 11 cases were run on 2027-01-01 against a copy of the app on a scratch database (dropped
afterwards; the real counts were the same before and after): the whole list in sortOrder then name (two
heads on 90 came by name), `?category=tuition` in small letters, `?active=true`, `?search=fee` matching
four names and `?search=LATE` matching two codes, `?sort=name,desc`, `?size=2&page=1` (page 2 of 3),
a category that does not exist and `?active=x` (400 VALIDATION_FAILED naming the parameter), `?sort=price`
(400 INVALID_SORT_FIELD listing the six) and `?size=500` (400 INVALID_PAGE_SIZE). There are no automated
tests.

<a id="e3"></a>
**[#3](#t3) · `GET /schools/current/fee-heads/{feeHeadDocsId}`** — built 2027-01-01

- [`auth_sessions`](../../models/identity/AuthSession.java), [`school_memberships`](../../models/identity/SchoolMembership.java), [`schools`](../../models/core/School.java) — *reads*: the sign-in, the membership and the school
- [`fee_heads`](../../models/finance/config/FeeHead.java) — *reads*: the one named, in this school only

### Request and response

<table>
<tr><th align="left">Request</th><th align="left">Response body</th></tr>
<tr valign="top">
<td><pre>
Cookie:  idtoken=…

GET /schools/current/fee-heads/{feeHeadDocsId}

No body, no query.
</pre></td>
<td><pre>
200 OK — FeeHeadResponse, the same row #1
answers, without nextStep

404 FEE_HEAD_NOT_FOUND — no head with this id
                         in this school; another
                         school's id is 404 too
</pre></td>
</tr>
</table>

**Looked up with the school, never by id alone.** Another school's id is a real id, and it answers
`404 FEE_HEAD_NOT_FOUND` here rather than that school's head. A malformed id is the same 404: nothing
here says whether an id exists elsewhere. **No gate runs on a read.**

**Tests.** 3 cases were run on 2027-01-01 against a copy of the app on a scratch database (dropped
afterwards; the real counts were the same before and after): an id from the list (200, the same row),
a made-up id (404) and a malformed id (404). There are no automated tests.

<a id="e4"></a>
**[#4](#t4) · `PATCH /schools/current/fee-heads/{feeHeadDocsId}`** — built 2027-01-01

- [`auth_sessions`](../../models/identity/AuthSession.java), [`school_memberships`](../../models/identity/SchoolMembership.java), [`schools`](../../models/core/School.java), [`school_subscriptions`](../../models/plans/SchoolSubscription.java) — *reads*: the sign-in, the membership and the school, for gates 1 and 2
- [`fee_heads`](../../models/finance/config/FeeHead.java) — *reads*: the one named, in this school only
- [`fee_heads`](../../models/finance/config/FeeHead.java) — *updates*: whichever fields were sent, `version` + 1

### Request and response

<table>
<tr><th align="left">Request body</th><th align="left">Response body</th></tr>
<tr valign="top">
<td><pre>
Cookie:  idtoken=…
Path:    {feeHeadDocsId}

{                                  // every field optional
  "headCode": "TUITION",           // only the code it has: it never changes
  "name": "Tuition Fee",           // blank is refused
  "description": "",               // "" clears it
  "category": "TUITION",
  "frequency": "MONTHLY",
  "defaultAmount": 2750,           // >= 0, 2 places
  "currencyCode": "INR",
  "taxable": true,
  "taxRatePercent": 18,            // needed while taxable
  "refundable": false,
  "concessionAllowed": true,
  "maximumConcessionPerYear": 20000,
  "lateFeeApplicable": true,
  "sortOrder": 10,
  "active": false,                 // switch it off, or true on
  "version": 0                     // REQUIRED, from #2 or #3
}
</pre></td>
<td><pre>
200 OK — FeeHeadResponse, the whole head as it
is now, version + 1, and a nextStep saying what
the edit means for bills and fee structures

400 VALIDATION_FAILED       — no version, an amount
                              below 0 or with 3 places
400 NOTHING_TO_UPDATE       — only a version was sent
400 FEE_HEAD_NAME_REQUIRED  — name sent blank
400 FEE_HEAD_CODE_FIXED     — a different code was sent
400 TAX_RATE_REQUIRED       — taxable with no rate
403 SCHOOL_NOT_ACTIVE       — gate 1
404 FEE_HEAD_NOT_FOUND      — not this school's head
409 SUBSCRIPTION_NOT_USABLE — gate 2
409 CONCURRENT_MODIFICATION — version is out of date
</pre></td>
</tr>
</table>

**What each field does when sent**

| Field | Sent as | Effect |
|---|---|---|
| `headCode` | the code it has | Ignored, so a form may send the whole head back. A different code is `400 FEE_HEAD_CODE_FIXED`: the code is the head's key, and every bill and fee structure keeps its own copy. To change a code, switch the head off and add a new one. |
| `name` | a new name | Changed. `""` → `400 FEE_HEAD_NAME_REQUIRED`: a head always has a name. |
| `description` | text or `""` | Changed, or cleared by `""`. |
| `category`, `frequency`, `currencyCode` | a value | Changed. Small letters are fine. |
| `defaultAmount`, `sortOrder`, `refundable`, `lateFeeApplicable` | a value | Changed. There is no way to clear the amount; send 0. |
| `taxable`, `taxRatePercent` | values | Changed, then checked **as the head ends up**: taxable with no rate → `400 TAX_RATE_REQUIRED`; not taxable → the rate is dropped. |
| `concessionAllowed`, `maximumConcessionPerYear` | values | Changed the same way: no concession → the limit is dropped. |
| `active` | `false` / `true` | Switched off: no new fee structure may use it, bills already made stay. `true` switches it back on. |
| `version` | **required** | Must equal the head's current version → otherwise `409 CONCURRENT_MODIFICATION` naming both. |

**Absent means unchanged.** A body with only `version` → `400 NOTHING_TO_UPDATE`. **Gates 1 and 2**, as every write here. **Looked up with the school**, so another school's id is `404`.

**Tests.** 16 cases were run on 2027-01-01 against a copy of the app on a scratch database (dropped
afterwards; the real counts were the same before and after): a rename with a new amount (version 0 → 1),
the old version again (409 CONCURRENT_MODIFICATION naming 1 and 0), only a version (400
NOTHING_TO_UPDATE), a blank name (400), `description: ""` clearing it, the same code sent back in small
letters with a new sortOrder (200, the code untouched), a different code (400 FEE_HEAD_CODE_FIXED, nothing
saved), taxable with no rate (400, nothing saved), taxable with 18 then `taxable: false` dropping the rate,
`concessionAllowed: false` with a limit sent (the limit dropped), `active: false` (the nextStep says it is
switched off) then `true`, no version at all (400 VALIDATION_FAILED) and another id (404). There are no
automated tests.

<a id="e5"></a>
**[#5](#t5) · `POST /schools/current/academic-years/{year}/fee-structures`** — built 2027-01-01

- [`auth_sessions`](../../models/identity/AuthSession.java), [`school_memberships`](../../models/identity/SchoolMembership.java), [`schools`](../../models/core/School.java), [`school_subscriptions`](../../models/plans/SchoolSubscription.java) — *reads*: the sign-in, the membership and the school, for gates 1 and 2
- [`academic_years`](../../models/core/AcademicYear.java) — *reads*: the year in the path, for its first and last day
- [`fee_structures`](../../models/finance/config/FeeStructure.java) — *reads*: whether the code is already used in this year
- [`school_classes`](../../models/academics/structure/SchoolClass.java) — *reads*, only when `classDocsId` is sent: that it is this year's and switched on, and its name for the answer
- [`fee_heads`](../../models/finance/config/FeeHead.java) — *reads*: every head the lines point at, in one read, for its frequency, that it is switched on, and its code and name for the answer
- [`academic_terms`](../../models/academics/structure/AcademicTerm.java) — *reads*, only when a part names a `termDocsId`: that the terms are this year's
- [`fee_structures`](../../models/finance/config/FeeStructure.java) — *insert*: `schoolId`, `academicYear`, `structureCode` tidied, `name`, `classDocsId`, `status` = DRAFT, `currencyCode`, `effectiveFrom`, `effectiveUntil`, `annualTotal` added up, `lines` numbered from 1, `installments` numbered from 1

### Request and response

<table>
<tr><th align="left">Request body</th><th align="left">Response body</th></tr>
<tr valign="top">
<td><pre>
Cookie:  idtoken=…
Path:    {year}   such as 2026-2027

{
  "structureCode": "CLASS_5_DAY",   // REQUIRED, max 40
  "name": "Class 5 day scholar fees",
                                    // REQUIRED, max 120
  "classDocsId": "6b37…",           // optional: every class
                                    // when left out
  "currencyCode": "INR",            // optional, INR
  "effectiveFrom": "2026-04-01",    // optional, year's first day
  "effectiveUntil": "2027-03-31",   // optional, year's last day
  "lines": [                        // REQUIRED, 1 or more
    { "feeHeadDocsId": "6b37…",     // REQUIRED, switched on
      "amount": 2500,               // REQUIRED, >= 0, 2 places
      "frequency": "MONTHLY",       // optional: the head's own
      "mandatory": true,            // optional, true
      "concessionAllowed": true,    // optional, true
      "remarks": "…" },             // optional, max 300
    { "feeHeadDocsId": "6b38…", "amount": 1000,
      "frequency": "QUARTERLY" }
  ],
  "installments": [                 // REQUIRED, 1 or more
    { "label": "Term 1",            // REQUIRED, max 80
      "termDocsId": "6b39…",        // optional, this year's
      "dueDate": "2026-04-10",      // REQUIRED, inside the year,
                                    // later than the part before
      "invoiceDate": "2026-04-01",  // optional, not after dueDate
      "sharePercent": 25,           // one of the two, and every
      "fixedAmount": 8500,          //   part the same way
      "graceDays": 7,               // optional
      "lateFeeAmount": 100 }        // optional
  ]
}
</pre></td>
<td><pre>
201 Created — FeeStructureResponse
Location: /schools/current/academic-years/{year}
          /fee-structures/{id}

{
  "feeStructureDocsId": "6b37…",
  "academicYear": "2026-2027",
  "structureCode": "CLASS_5_DAY",
  "name": "Class 5 day scholar fees",
  "classDocsId": "6b37…",         // absent: every class
  "className": "Class 5",         // from school_classes
  "status": "DRAFT",
  "currencyCode": "INR",
  "effectiveFrom": "2026-04-01",
  "effectiveUntil": "2027-03-31",
  "annualTotal": 34000.00,        // 2500×12 + 1000×4
  "lines": [
    { "lineNo": 1,
      "feeHeadDocsId": "6b37…",
      "feeHeadCode": "TUITION",   // from fee_heads
      "feeHeadName": "Tuition Fee",
      "amount": 2500.00,
      "frequency": "MONTHLY",
      "timesAYear": 12,
      "yearlyAmount": 30000.00,
      "mandatory": true,
      "concessionAllowed": true }, …
  ],
  "installments": [
    { "installmentNo": 1, "label": "Term 1",
      "dueDate": "2026-04-10",
      "sharePercent": 25.00, "graceDays": 7,
      "lateFeeAmount": 100.00 }, …
  ],
  "version": 0,
  "createdAt": "…", "updatedAt": "…",
  "nextStep": "Draft CLASS_5_DAY saved for
    2026-2027 with 2 lines and 4 parts. The
    shares add up to 100%. Check it, then
    switch it on (#9) so it can make bills."
}

400 VALIDATION_FAILED          — a required field missing,
                                 no lines or no parts, an
                                 amount below 0 or with 3
                                 places, a share above 100
400 INVALID_VALUE              — a frequency or currency
                                 that does not exist
400 FEE_STRUCTURE_CODE_INVALID — a space or symbol in it
400 EFFECTIVE_DATES_INVALID    — outside the year, or
                                 from after until
400 FEE_HEAD_REPEATED          — one head on two lines
400 LINE_FREQUENCY_ON_DEMAND   — a line ends up ON_DEMAND
400 INSTALLMENT_SPLIT_INVALID  — share and fixed mixed, or
                                 a part with neither or both
400 DUE_DATE_OUTSIDE_ACADEMIC_YEAR
400 DUE_DATES_OUT_OF_ORDER     — a part not later than the
                                 one before
400 INVOICE_DATE_AFTER_DUE_DATE
403 SCHOOL_NOT_ACTIVE          — gate 1
404 ACADEMIC_YEAR_NOT_FOUND    — no such year here
404 CLASS_NOT_FOUND            — not this year's class
404 FEE_HEAD_NOT_FOUND         — a line's head is not
                                 this school's
404 TERM_NOT_FOUND             — a part's term is not
                                 this year's
409 SUBSCRIPTION_NOT_USABLE    — gate 2
409 FEE_STRUCTURE_CODE_TAKEN   — the code is used in this
                                 year already
409 CLASS_SWITCHED_OFF
409 FEE_HEAD_SWITCHED_OFF      — a line's head is off
</pre></td>
</tr>
</table>

**Every field on the request**

| Field | Required | What it accepts, and what its absence means |
|---|---|---|
| `structureCode` | **yes** | The school's own key, unique in the year. Trimmed and put in capitals. Only letters, digits and underscores → otherwise `400 FEE_STRUCTURE_CODE_INVALID`. Never changed once made ([a code is never edited](../../../../../../../../../memory/backend/code-writing-rules/model/a-code-is-never-edited.md)). |
| `name` | **yes** | What staff read. Can be reworded any time. |
| `classDocsId` | no | One class of this year, by id, and it must be switched on. Left out means the plan is for every class in the year. |
| `currencyCode` | no | One of [CurrencyCode](../../models/common/enums/CurrencyCode.java). Left out means `INR`. |
| `effectiveFrom`, `effectiveUntil` | no | The dates bills may be made between. Left out means the year's first and last day. Both inside the year, from not after until. |
| `lines[]` | **yes**, 1 or more | What is charged. Numbered 1, 2, 3 in the order sent. |
| `lines[].feeHeadDocsId` | **yes** | A head of this school, switched on, from #2. The same head on two lines → `400 FEE_HEAD_REPEATED`. |
| `lines[].amount` | **yes** | What this class pays **each time the charge comes round**: 2500 a month, 1000 a quarter. 0 or more, two places. |
| `lines[].frequency` | no | One of [FeeFrequency](../../models/finance/enums/FeeFrequency.java), when this class differs from the head. Left out means the head's own. Whichever it ends up, `ON_DEMAND` is refused: such a charge cannot be planned for a year. |
| `lines[].mandatory` | no | Left out means `true`. `false` for a charge a family may refuse, such as transport. |
| `lines[].concessionAllowed` | no | Left out means `true`. |
| `lines[].remarks` | no | Why this class pays a different amount. Blank is stored as nothing. |
| `installments[]` | **yes**, 1 or more | When it is paid. Numbered 1, 2, 3 in the order sent, which must be date order. |
| `installments[].label` | **yes** | What parents see on the bill. |
| `installments[].termDocsId` | no | A term of this year, when the part lines up with one. |
| `installments[].dueDate` | **yes** | Inside the year, and later than the part before it. |
| `installments[].invoiceDate` | no | When the bills for this part go out. Not after the due date. |
| `installments[].sharePercent` / `fixedAmount` | one of them | Either this part's share of the year's total (0 to 100), or its exact amount. **Every part the same way.** Whether they add up is checked by #9, not here. |
| `installments[].graceDays`, `lateFeeAmount` | no | For the late fee a later phase adds. Stored as sent. |

**The year's total** (`annualTotal`) is every line's amount times how many times a year its frequency comes round: `MONTHLY` 12, `BI_MONTHLY` 6, `QUARTERLY` 4, `HALF_YEARLY` 2, `ANNUAL` and `ONE_TIME` 1. The answer shows the count and the yearly amount on each line, so a person can see how the total was reached.

**Ignored if sent:** `status` (a new plan is always a draft; #9 switches it on), `lineNo` and `installmentNo` (the position in the list), `schoolId` and `version`.

**Gates 1 and 2**, as every write. **No gate 4**: a school sets next year's fees before the year starts, so the year only has to exist. **The code check is the enforcement**, as for fee heads: `school_year_structure_code_uniq` is built on demand.

**Tests.** 18 cases were run on 2027-01-01 against a copy of the app on a scratch database (dropped
afterwards; the real counts were the same before and after): a two-line plan for one class with four
shares of 25 (201, total 34000.00 from 2500×12 and 1000×4, the class name and head codes filled in, a
blank remark dropped, the nextStep saying the shares reach 100%), a plan for every class by fixed
amounts that do not add up, billed from June (201, the nextStep says 20000.00 is not the total), the
same code again in capitals (409), a code with a space (400), an unknown year (404), another year's
class id (404), a made-up head id (404), a head switched off (409), one head on two lines (400), a head
charged on demand with no frequency on the line (400), a share and a fixed amount mixed (400), a part due
outside the year (400), parts out of date order (400), bills sent after they are due (400), a made-up
term id (404), a body with no lines (400 VALIDATION_FAILED), bills until after the year's end (400
EFFECTIVE_DATES_INVALID) and an amount with three decimal places (400 VALIDATION_FAILED). A real term on
a part was not tried. There are no automated tests.

<a id="e6"></a>
**[#6](#t6) · `GET /schools/current/academic-years/{year}/fee-structures`** — built 2027-01-01

- [`auth_sessions`](../../models/identity/AuthSession.java), [`school_memberships`](../../models/identity/SchoolMembership.java), [`schools`](../../models/core/School.java) — *reads*: the sign-in, the membership and the school
- [`academic_years`](../../models/core/AcademicYear.java) — *reads*: that the year in the path exists
- [`fee_structures`](../../models/finance/config/FeeStructure.java) — *reads*: one page of this school's plans for the year, filtered and ordered in the database

### Request and response

<table>
<tr><th align="left">Request</th><th align="left">Response body</th></tr>
<tr valign="top">
<td><pre>
Cookie:  idtoken=…
Path:    {year}   such as 2026-2027

GET /schools/current/academic-years/{year}/fee-structures
      ?classDocsId=6b37…     // optional, one class
      &status=DRAFT          // optional, FeeStructureStatus
      &search=day            // optional, in the name or code
      &page=0&size=20        // optional, size at most 100
      &sort=name,desc        // optional, see below
</pre></td>
<td><pre>
200 OK — PageResponse of FeeStructureRowResponse

{
  "content": [ {
    "feeStructureDocsId": "6b37…",
    "academicYear": "2026-2027",
    "structureCode": "CLASS_5_DAY",
    "name": "Class 5 day scholar fees",
    "classDocsId": "6b37…",   // absent: every class
    "status": "DRAFT",
    "currencyCode": "INR",
    "effectiveFrom": "2026-04-01",
    "effectiveUntil": "2027-03-31",
    "annualTotal": 34000.00,
    "lineCount": 2,           // the lines and parts
    "installmentCount": 4,    //   themselves are on #7
    "version": 0,
    "createdAt": "…", "updatedAt": "…"
  } ],
  "page": 0, "size": 20,
  "totalElements": 3, "totalPages": 1
}

400 VALIDATION_FAILED     — fieldErrors.status for a
                            status that does not exist
                            (the sentence lists the five)
400 INVALID_SORT_FIELD    — a sort field not in the list
400 INVALID_PAGE_SIZE     — size above 100 or below 1
404 ACADEMIC_YEAR_NOT_FOUND — no such year here
</pre></td>
</tr>
</table>

**Every query parameter**

| Parameter | What it accepts, and what its absence means |
|---|---|
| `classDocsId` | One class, by id, as typed. Absent returns every plan of the year, the ones for every class included. An id that is not a class of the year matches nothing rather than answering 404, since the list is a filter, not a lookup. |
| `status` | One of [FeeStructureStatus](../../models/finance/enums/FeeStructureStatus.java), any case: `DRAFT`, `PENDING_APPROVAL`, `ACTIVE`, `SUPERSEDED`, `RETIRED`. Absent returns all. Anything else → `400 VALIDATION_FAILED` with `fieldErrors.status` listing the five. |
| `search` | Ignoring case, anywhere in the name or the code. Blank is absent. |
| `page`, `size` | Page 0 first; size 20 unless given, at most 100. |
| `sort` | `structureCode` (the default), `name`, `status`, `annualTotal`, `effectiveFrom`, `createdAt` or `updatedAt`, with `,desc` to reverse. |

**The order is by code, and the newest of a code first** (`structureCode` then `createdAt` descending), so when #10 makes a new version of a plan it sits above the one it replaces. **The year must exist**: an unknown year is a 404, not an empty page, since "that year does not exist" and "that year has no plans" are different answers. **No gate runs**: a suspended or unpaid school can still see its own plans. The page shape is the same `PageResponse` every list in the backend answers.

**Tests.** 13 cases were run on 2027-01-01 against a copy of the app on a scratch database (dropped
afterwards; the real counts were the same before and after), with three drafts made by #5: the whole list
in code order with the counts of lines and parts on each row, `?classDocsId=` for one class (two of the
three), a class id of another year (an empty page), `?status=draft` in small letters (all three) and
`?status=active` (none), `?search=day` matching a name and `?search=HOSTEL` a code, `?sort=annualTotal,desc`,
`?size=2&page=1` (page 2 of 2), `?status=open` (400 VALIDATION_FAILED with `fieldErrors.status` listing
the five), `?sort=price` (400 INVALID_SORT_FIELD listing the seven), an unknown year (404) and `?size=500`
(400 INVALID_PAGE_SIZE). There are no automated tests.

<a id="e7"></a>
**[#7](#t7) · `GET /schools/current/academic-years/{year}/fee-structures/{feeStructureDocsId}`** — built 2027-01-01

- [`auth_sessions`](../../models/identity/AuthSession.java), [`school_memberships`](../../models/identity/SchoolMembership.java), [`schools`](../../models/core/School.java) — *reads*: the sign-in, the membership and the school
- [`academic_years`](../../models/core/AcademicYear.java) — *reads*: that the year in the path exists
- [`fee_structures`](../../models/finance/config/FeeStructure.java) — *reads*: the one named, in this school's year only
- [`fee_heads`](../../models/finance/config/FeeHead.java) — *reads*: every head the lines point at, in one read, for its code and name
- [`school_classes`](../../models/academics/structure/SchoolClass.java) — *reads*, only when the plan is for one class: its name
- [`fee_invoices`](../../models/finance/billing/FeeInvoice.java) — *counts*, in the database, grouped by part: how many bills this plan has made, voided ones left out

### Request and response

<table>
<tr><th align="left">Request</th><th align="left">Response body</th></tr>
<tr valign="top">
<td><pre>
Cookie:  idtoken=…
Path:    {year}                such as 2026-2027
         {feeStructureDocsId}  from #5 or #6

GET /schools/current/academic-years/{year}
      /fee-structures/{feeStructureDocsId}
</pre></td>
<td><pre>
200 OK — FeeStructureResponse, as #5 answers it,
without nextStep, and on every part:

  "installments": [
    { "installmentNo": 1, "label": "Term 1",
      "dueDate": "2026-04-10", "sharePercent": 25.00,
      "invoiceCount": 0 },    // bills made, voided
    …                         //   ones left out
  ]

Each line carries feeHeadCode, feeHeadName,
timesAYear and yearlyAmount; className is
filled in for a one-class plan.

404 ACADEMIC_YEAR_NOT_FOUND  — no such year here
404 FEE_STRUCTURE_NOT_FOUND  — not this school's,
                               or another year's
</pre></td>
</tr>
</table>

**Looked up with the school and the year.** Another school's id, or the same school's id under
another year, is a `404`, never that plan. **The year is checked first**, so an unknown year says
so rather than "no such plan". **No gate runs**: a suspended or unpaid school can still read its own
plans. **A head deleted since** leaves its line with the id alone and no code or name; nothing
deletes heads yet, so this is only a safety.

**Tests.** 6 cases were run on 2027-01-01 against a copy of the app on a scratch database (dropped
afterwards; the real counts were the same before and after): a two-line, four-part plan for one class
(200 with the class name, each line's head code and name, 2500×12 and 1000×4, and `invoiceCount` 0 on
every part since nothing makes bills yet), a plan for every class (200, no class), the plan's id under
another year of the same school (404 FEE_STRUCTURE_NOT_FOUND), a made-up id (404), an unknown year
(404 ACADEMIC_YEAR_NOT_FOUND), and the same id after the head was switched off (200, the line still
names it). The bill counts above zero could not be tried until #12 makes bills. There are no automated
tests.
