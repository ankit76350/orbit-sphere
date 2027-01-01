# controllers/finance — API plan

**Nothing is built yet. Plan written on 2026-12-30, waiting for the owner's yes.**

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
| <a id="t1"></a>#1 | `POST /fee-heads` | **Add a fee head**: code, name, category, how often, starting amount, tax, refundable, discount allowed. | [`fee_heads`](../../models/finance/config/FeeHead.java) |
| <a id="t2"></a>#2 | `GET /fee-heads?category=&active=&search=` | **The school's fee heads**, in `sortOrder`. | [`fee_heads`](../../models/finance/config/FeeHead.java) |
| <a id="t3"></a>#3 | `GET /fee-heads/{feeHeadDocsId}` | **One fee head.** | [`fee_heads`](../../models/finance/config/FeeHead.java) |
| <a id="t4"></a>#4 | `PATCH /fee-heads/{feeHeadDocsId}` | **Edit** the name, amount, tax and flags, or turn it off (`active: false`). The code can be changed only while no bill uses it. | [`fee_heads`](../../models/finance/config/FeeHead.java), reads [`fee_invoices`](../../models/finance/billing/FeeInvoice.java) |

## 2. Fee structures (what one class pays in one year)

| # | Method and endpoint | What it is for | Collections |
|---|---|---|---|
| <a id="t5"></a>#5 | `POST /academic-years/{year}/fee-structures` | **Make a draft**: code, name, class (or every class), the lines (fee head and amount) and the parts (label, due date, share or fixed amount). | [`fee_structures`](../../models/finance/config/FeeStructure.java), reads [`fee_heads`](../../models/finance/config/FeeHead.java), [`school_classes`](../../models/academics/structure/SchoolClass.java), [`academic_terms`](../../models/academics/structure/AcademicTerm.java) |
| <a id="t6"></a>#6 | `GET /academic-years/{year}/fee-structures?classDocsId=&status=` | **The year's structures**, newest version of each first. | [`fee_structures`](../../models/finance/config/FeeStructure.java) |
| <a id="t7"></a>#7 | `GET /academic-years/{year}/fee-structures/{feeStructureDocsId}` | **One structure**, with each line's fee head name and how many bills it has made per part. | [`fee_structures`](../../models/finance/config/FeeStructure.java), [`fee_heads`](../../models/finance/config/FeeHead.java), [`fee_invoices`](../../models/finance/billing/FeeInvoice.java) |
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
