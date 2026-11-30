# Phase 10 business intelligence delivery

Open **Business intelligence** in the existing administration navigation or visit `/admin/analytics`. Choose a report, calendar dates and an optional admission cycle. Apply the filters before downloading the aggregate CSV. The workspace uses the existing admin shell, session and workflows.

## Repository audit and coverage

| Operational source | Existing functionality found | Reporting delivered |
| --- | --- | --- |
| CRM and public site | Leads, website entry points, current stages and conversions, follow-up tasks. CRM had a current totals view and client-generated CSV. | Enquiry cohorts, linked conversion, current-stage breakdown, source completeness, web enquiries and current follow-up queues. |
| Admissions | Applications, cycles, state and current confirmation timestamp. | New applications, status breakdown, confirmations and distinct confirmed students. |
| Student and counsellor portals | Onboarding, document requirements and replacements, assignments, appointments and service usage. | Profile and onboarding volumes, document review and checklist queues, assignment workload total, dated meeting outcomes and entitlement usage aggregate. |
| Commercial | Versioned agreements, confirmed payments, refunds, credits, write-offs and amendments. | Gross/refunds/net, payment-method distribution, contracted and net outstanding fees, pending and excluded legacy records. |
| Engagement and support | Moderate-and-publish workflow, approved resources, bookmarks, event registrations and ticket lifecycle. | Aggregate publication, bookmark, registration and ticket counts. |
| NEET | Live approved-publication workflow, with official source acquisition deferred. | No NEET signal presented in management analytics. |

## API and permissions

All endpoints are under `/api/v1/admin/analytics`. Requests use the staff session, verified email, staff MFA and active-account checks maintained by the portal authorization module.

| Endpoint | Contract |
| --- | --- |
| `GET /catalogue` | Returns the section keys the current role can access. |
| `GET /report` | Returns metric rows, an optional fixed-category breakdown and report metadata. |
| `GET /export` | Returns audited UTF-8 aggregate CSV with dates, currency units, definitions and generation time. |

`report` and `export` accept required `from` and `to` ISO dates, optional `cycle` (2000–2100), and optional `section` (default `executive`). Other keys and ranges over 366 days receive HTTP 400. The admission cycle applies only to application and confirmation measures. Anonymous callers receive 401. Students and counsellors cannot access the endpoints. Administrators can view and export operational metrics. The finance report and its export require super administrator access. Exports and finance views write an audit entry containing actor, report and filters.

Reports expose aggregate values and fixed operational categories. They contain no student identifiers, raw source labels, document contents, payment references, or private communication. Drill-down links open existing modules, where their existing permissions apply.

## Metric contracts and historical coverage

The backend registry in `apps/backend/src/modules/analytics/metrics.ts` contains the source and definition for each metric. Each dated result uses the inclusive IST dates converted to a half-open UTC interval. The prior period is contiguous and has the same duration. Differences are absolute. Rate differences are percentage points. Current snapshots do not have historical comparators. A conversion rate with no enquiries is undefined.

Lead cohort conversion reflects current linkage, and older cohorts have had more time to convert. Application status and appointment outcomes also reflect current state. Reopened applications lose the canonical confirmation timestamp. Mutable records, deletions, and pre-existing gaps constrain retrospective reports. No historical status path or event attendance is reconstructed. The as-of timestamp is report generation time. Each report is read from a single repeatable PostgreSQL snapshot.

### Financial definitions

- Gross collections sum confirmed and verified payments linked to versioned agreements by recorded payment date. Refunds use their own recorded creation dates. Net collections are gross collections less refunds in the same period.
- Contracted fees sum the original agreement fees and amendments across versioned agreements.
- Net outstanding fees use the same Phase 8 settlement formula as individual ledgers. They are contracted fees less credits, write-offs and net confirmed collections. The result is a signed portfolio balance that can include overpayments offsetting other unpaid fees.
- Money is aggregated as integer paise on the backend. The dashboard formats INR for display. CSV values remain in paise.
- These are operational cash and agreement measures. Recognized accounting revenue and profit require accounting records and rules outside this model.

## Remaining implementation checklist

- Build the allowlisted report builder, persistent saved and shared reports, scheduling, protected export jobs, and PDF and Excel output.
- Add cohort observation windows, immutable status-event history, historical admission drill-downs, more dimensions and configurable management thresholds.
- Add assignment-scoped counsellor reporting, capacity-normalized appointment utilization, per-service entitlement measures, document verification timing and additional operational breakdowns where recorded data supports them.
- Add ageing, package performance, unallocated credits and expanded payment reconciliation. Review client accounting and attribution policies before adding finance or marketing metrics that depend on them.
- Add privacy-reviewed communication summaries, event attendance, CMS funnel instrumentation, coverage-driven retention policies and public site usage metrics.
- Benchmark realistic row counts and query plans before selecting reporting indexes, rollups or caching. Current integration checks use an isolated fixture database.
- Obtain client approval for financial access, report recipients, retention and thresholds before wider rollout. Phase 11 readiness remains open.

## Database

No schema changes or dependencies. For a fresh QA database apply the existing migrations with the repository setup instructions. Never reset an existing database for reporting.

## Verification

- Applied the 14 existing SQL migrations using `psql` in an isolated PostgreSQL database. Backend and frontend type checks, lint and production builds passed. The full test selection passed 47 backend and 8 frontend tests.
- The finance regression fixture reconciled gross collections of 7,500 paise, refunds of 1,000 paise, net collections of 6,500 paise and outstanding fees of 3,500 paise with the operational ledger. A pending 2,500-paise payment was excluded.
- Production Chromium exercised staff OTP, anonymous portal redirect, date-filtered reports, CSV retrieval, the regular-admin finance denial and super-admin finance access. Checked widths of 320, 390, 768, 1024 and 1440 CSS pixels for page overflow. Verified programmatic form labels. A full accessibility audit and assistive-technology testing remain open.
- Local authenticated HTTP timing through the production frontend proxy and backend used eight sequential one-day requests per section on the isolated fixture database. Executive 16/18/20 ms, CRM 23/24/29 ms, finance 30/49/69 ms (minimum/median/maximum). These measurements include the local request path and do not establish production query capacity.
