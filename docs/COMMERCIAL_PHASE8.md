# Phase 8 commercial operations

## Starting audit

| Area | Existing state |
| --- | --- |
| CounsellingPlan, StudentPlan and Payment | Schema only. Legacy paid field and recorded status do not establish verified collections. |
| Booking, attendance and availability | Existing CRM and student/counsellor appointment flows, serializable overlap checks and assignment boundaries. |
| Notifications and audit | Existing transactional portal event records and CRM audit logs. |
| Public presentation and student navigation | Phase 7 site shell and Phase 5 protected student shell available. |
| Financial workflows | Verified ledger, instalments, refunds, immutable snapshots, receipts and package entitlements missing. |

Implement additive records on the existing models, server-side financial rules, role-scoped APIs, the existing appointment integration, and then public, student and admin views. The brief ends during the discounts section. INR, manual verification and explicit staff authorization are the initial scope.

## Workspaces and permissions

- `/counselling-packages` exposes only approved public versions. Visitors can compare two to four entries and send a package enquiry through the existing website form.
- `/admin/commercial` manages draft, preview, duplication, publication, withdrawal and archival. Administrators create agreements from approved versions, manage instalments and approved amendments, record and verify offline collections, and view and export collections by date and package. Refunds, credits and write-offs are restricted to super admins.
- `/student/packages` shows the owner’s agreement, validity, terms, instalments, ledger, receipts and service usage. Students can submit a pending claim, write to the admissions team or reserve a package session in their calendar.
- The assigned counsellor’s case has a **Packages** tab. It exposes entitlement and service history, without financial totals, prices, payment references or receipts. Counsellors may record service delivery and reserve a session for an assigned student.

The backend applies the existing role, verified session and origin controls on every protected operation. Receipt details are fetched from an owner-scoped endpoint and rendered to a PDF with the existing jsPDF dependency. No private receipt URL or unauthenticated financial data is exposed.

## Business rules

- Money is INR integer paise. Discount and tax percentages use basis points and half-up rounding. Tax applies to the agreed price after discounts. Check the configured tax treatment with the consultancy’s finance adviser. Receipts acknowledge verified collection and are not tax invoices.
- Publication creates an immutable version. An agreement stores the selected version, approval and acceptance references, approved fee and conditions, benefits and validity terms. Edits to the package draft cannot change enrolments or receipts. Additional sessions, charges or validity extensions are recorded as append-only amendments. Use a new agreement for a replacement package or renewal, with any approved credit recorded separately.
- Equal instalments distribute remainder paise to the earliest dates. Custom instalments must total the agreed amount. Confirmed payments allocate to the oldest outstanding instalments. Refunds are recorded after funds have been sent and reverse the original allocations starting with the latest original position. Any approved credit or write-off is allocated separately from collections. Unapplied cash credit is not supported. Overpayment confirmation is blocked.
- Pending claims confer no collection, payment receipt or benefit activation. An administrator verifies reliable evidence outside the portal. Enable dual control globally through `FINANCE_DUAL_CONTROL=true`, or by method using `FINANCE_DUAL_CONTROL_METHODS=CASH,BANK_TRANSFER`. Confirmed aggregate revenue reports use payment dates and recorded refund dates. Outstanding represents the current ledger across the selected package scope.
- Activation requires an unexpired agreement and an initial obligation satisfied by verified collections or an expressly authorized adjustment. Package booking also checks arrears, eligibility for the active counsellor assignment, validity through the end of the appointment, and entitlement capacity. Scheduling reserves a session. Completion consumes it. Cancellations and no-shows release it. Existing general counselling continues through the original appointment path.
- Lists and filtered exports expose only authenticated, scoped data. Financial mutations use serializable transactions. Request keys support replay-safe enrolments, claims, refunds, credits, amendments and off-calendar usage. Financial records with historical relationships have restrictive foreign keys. Existing legacy records are preserved, and legacy `RECORDED` payments are excluded from verified collections.

## API paths

| Scope | Paths |
| --- | --- |
| Public | GET `/api/v1/public/packages` |
| Admin | `/api/v1/admin/commercial` with `/packages`, `/packages/:slug/:action`, `/students`, `/enrolments`, `/enrolments/:id`, `/enrolments/:id/status`, `/enrolments/:id/amendments`, `/enrolments/:id/credits`, `/enrolments/:id/payments`, `/payments/:id/:action`, `/refunds`, `/instalments/:id`, `/receipts/:id`, `/enrolments/:id/usage`, `/usage/:id/reverse` and `/report` |
| Student | `/api/v1/student/commercial` with enrolment list and detail, claim submission, receipts and support |
| Counsellor | `/api/v1/counsellor/commercial` with assigned enrolment list and detail, service usage and support |
| Appointments | Existing student slot and assigned counsellor scheduling APIs accept optional `packageId`; rescheduling retains the reservation’s agreement |

Apply additive migration `20261129060000_commercial_operations` using the standard Prisma deployment process. Review the receipt issuer and tax language before production. No default plans, prices, payments or business records are seeded.

## Remaining scope

This phase records verified offline activity. It does not transmit money. Gateway checkout and webhooks, private evidence file intake, reconciliation against provider statements, automated collection reminders and tax invoices need provider or client approval and implementation. Cross-agreement transfer of paid balances and unattended renewal charging are outside this ledger. Agreement amendments cover additional charges, sessions, credits and expiry changes, with separate benefits set through published package versions.

## Verification

- Frontend and backend lint, type checking and production builds passed. All 34 backend tests and eight frontend tests passed.
- PostgreSQL regressions cover immutable pricing, exact rounding and schedules, payment and refund replay, receipt ownership, counsellor financial redaction, concurrent session reservation, cancellation and completion, credits, and package-filtered collections.
- Production Chromium verified an approved public package, student claim, staff OTP, administrator payment verification and student PDF receipt download. Layouts were checked at 320, 390, 768, 1024 and 1440 CSS pixels.
- All 13 migration SQL files applied with `psql` to disposable PostgreSQL 17. A separate upgrade fixture verified legacy package, agreement and payment values survived without promoting an old payment to a verified collection. Native Prisma deployment remains unverified due to HTTP 403 from its engine host. Tests used the temporary JavaScript client and PostgreSQL adapter described in the Phase 5 report.

## Combined-branch fixes

A retry with an unchanged payment request key returns the original record even after rejection. Rejection preserves the submitted reference in the restricted audit record and releases the reference for a new claim. After a completed agreement is refunded, a resulting outstanding balance can be settled without reactivating service entitlements. Package draft edits retain their original slug. Duplicate and new drafts can select a slug.

Combined-branch verification passed all 35 backend and eight frontend tests, lint, type checks and both production builds. The full SQL migration chain applied to a fresh isolated PostgreSQL database. Production Chromium rechecked CMS publication and enquiry intake, counsellor case access, and the commercial verification and receipt flow.
