# Phase 9.1 final verification

## Operational changes

The admin overview now uses one bounded PostgreSQL snapshot for its six work metrics, pending consultancy payment verification count and short actionable queues. Active students are those with a current active-staff assignment. Follow-ups are counted against the India calendar day. Admin shell loads for CRM, CMS and reports avoid doing dashboard queries. Full queues stay in CRM and audited exports stay in Reports. The counsellor dashboard is assignment-scoped and shows appointments, recent assignments, callbacks due through today and student case actions. The student home shows the most recently updated application, required uploads and the earliest scheduled appointment directly from persisted records.

Social discovery, membership editing, discussion, comments and moderation have been retired from the application. Existing records and applicable membership checks on historic announcements stay intact. Administrators continue to publish admission updates, notices and event reminders. Private correspondence and support remain available under Updates and messages. New announcements use exam, year or package criteria.

## Actual test results

| Check | Result |
| --- | --- |
| TypeScript, ESLint and production builds | Passed for backend and frontend |
| Backend Vitest | 47 passed on freshly migrated isolated PostgreSQL, with Mailpit |
| Frontend Vitest | 3 passed |
| Python historical-data pipeline | 2 passed |
| Existing SQL migrations | 14 applied in order with psql on the disposable test database |
| Prisma validation | The matching Prisma WASM schema validator passed. Native CLI validation hit HTTP 403 at the engine checksum host. |
| Production browser workflow | Passed with fictional records |

An interrupted trial browser run left synthetic records in the earlier QA database. The existing CRM assertion assumes an empty admissions fixture population. The final automated suite ran on a new disposable database.

The repeated walkthrough covered public enquiry, staff OTP, assignment, student email verification and conversion, counsellor plan and manual recommendation, document request/upload/review, booking, admissions, plan enrolment, payment and receipt, business draft publication and unpublication, achievement publication and withdrawal. The public and authenticated browser sessions used the published API paths and backend access checks. Predictor UI/API and community discovery returned 404. Factual college explorer and historical cutoffs returned 200.

The browser uploaded a replacement, checked fresh consent, rejected early publication, associated the approved image with two pages and archived it from Website Content. The previous image URL returned 404. Both pages kept their text and stopped referencing the archived image on reload. The archive action was exercised through the browser control with the confirmation accepted by automation. Database tests also confirmed archive republishing is rejected, authorized retained previews work, unauthorized access is blocked, evidence stays private, and archive/withdraw audit entries persist. A third-party cache that ignores no-store or copies already downloaded cannot be revoked by the application.

## Accessibility and responsive checks

axe-core 4.14.1 scanned 16 rendered states against available WCAG 2.0, 2.1 and 2.2 A/AA rules. The sample covered home, services, contact, login, registration, three dashboards, enquiry/student management, documents, calendar, payments and CMS business, media and approval screens. The first pass found the missing homepage document title and label/name mismatches on brand links, the student profile link and enquiry record buttons. After fixes, the final scans reported zero violations in those sampled states.

Keyboard testing opened the mobile menu, moved focus into its dialog, closed it with Escape and verified focus returned to the trigger. Browser forms, upload controls and state messages were exercised in the wider walkthrough. Full assistive-technology coverage, manual checks for every state and formal WCAG conformance remain open.

Homepage and all three dashboards had no horizontal page overflow at 320, 375, 390, 430, 768, 1024, 1440 and 1920 CSS pixels. CMS had no page overflow at 390, 768 and 1440 CSS pixels. Additional audited states were sampled at 390 CSS pixels.

## Local performance observations

These figures come from the production browser run against local fixture data. Encoded JavaScript body sizes reflect resource timing entries on the route, including shared chunks. The figures are single navigations, without deliberate network or CPU throttling.

| Route | JavaScript files | Encoded KiB | DOM content loaded |
| --- | ---: | ---: | ---: |
| Homepage | 10 | 228 | 94 ms |
| Admin dashboard | 10 | 187 | 49 ms |
| Counsellor dashboard | 10 | 186 | 35 ms |
| Student dashboard | 10 | 186 | 30 ms |
| CMS business and media | 11 | 224 | 30 ms |

Median local warmed request times over five requests per URL were 12 ms for services, 10 ms for success stories and 3 ms for the results API. Production Core Web Vitals, realistic database-scale benchmarks and a controlled comparative baseline were unavailable.

## Handover

No Prisma migration, package change or live data change was needed. Reviewed results are summarized in the [final matrix](PHASE_9_1_FINAL_MATRIX.md). The [daily guide](SMALL_TEAM_OPERATIONS.md) lists where to perform each task. The platform is ready for client content review and acceptance testing. The remaining externally approved content and deployment checks are documented in the [media handover](PHASE_9_1B_MEDIA_AND_HANDOVER.md).
