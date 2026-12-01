# Implementation status

Phase 1 stabilizes the uploaded Next.js and Express monorepo. Existing public and portal pages, authentication and migration history are preserved.

| Module | Implemented | Remaining |
| --- | --- | --- |
| Public site | Homepage, pathways, services, FAQ, calls to action, location, public contact links and community preview. | Approved brand, legal and marketing content. |
| Colleges and courses | Static course pathways and up to 100 verified college entries. College and saved-college schema. | Course catalogue, management, comparisons and full directory search. |
| Outcomes | Public verified/published/consent-linked results, student results gallery with year/course/search filters, a portrait preview for approved result photos. Fictional examples are retained as test fixtures and excluded from the gallery. | Organisation-approved records and consent workflow. |
| Enquiries | Zod validation, database-backed callback request and reference, optional nullable message persistence, newest 50 listed in admin. The public form sends contact fields and the optional message. | Workflow editing, follow-ups, conversions and anti-abuse. |
| Student portal | Account/profile overview, academic fields, document listing/upload/download, assigned counsellor display, browser-local checklist and results. | Full onboarding, privacy-safe checklist persistence and broader student services. |
| Staff and counsellor | Staff account bootstrap, admin dashboard, active-assignment-scoped counsellor dashboard, searchable academic records and private admin downloads. | Staff lifecycle UI, assignment editing, counsellor record workflows and granular capabilities. |
| Authentication | Separate student and staff Better Auth instances, password sign-in, student registration and email verification, password recovery, student logout, staff email OTP and role-gated portals. | Production SMTP, proxy/rate-limit configuration, staff MFA and trust policy, broader session and recovery assurance. |
| Documents | Owner/admin access, raw PDF bounds and signature check, private filesystem and metadata. | Scanning, secure object migration, download audit, retention and recovery. |
| CMS | Admin publishes validated JSON for contact, social links and testimonials; public reads published content. | Editorial workflow, richer editing and moderation. |
| Reporting | Current admin totals, filters and summary CSV. | Historical analytics, finance reports and auditable reporting workflows. |
| Meetings, plans and payments | Prisma schema and meeting count. | Scheduling, payment ledger workflows, refunds and application state management. |
| Community and communication | Public preview, community/post schema and SMTP authentication messages. | Member portal, access controls, moderation, messaging and notification workflows. |
| NEET predictor, historical cutoffs and admission management | NEET predictor and historical cutoff frontend demos. | Production prediction, official datasets and admission management. |
| Infrastructure | Compose definitions, PostgreSQL-backed Prisma, SMTP integration with Mailpit; liveness and database readiness probes. | Private MinIO, image provenance/pinning, production proxy and infrastructure, CI. |

## Security and compatibility findings

- Student and staff secrets and cookie prefixes are distinct. Cookie security follows the configured frontend protocol. Sessions are database-backed with different lifetimes. App gates recheck current role, email verification and staff MFA enrollment. Logout and password reset behavior are controlled by Better Auth. The standalone `Session.revokedAt` field is not an application-wide revocation mechanism.
- Staff self-registration is disabled. Staff login uses Better Auth's second-factor challenge, encrypted email OTP storage and the package's account lockout defaults. The UI does not opt in to trusted devices. Enrollment/recovery and the native trusted-device and auxiliary second-factor endpoints still need explicit production policy and verification.
- Password recovery is designed to be neutral for ineligible portal accounts. Student verification and recovery were exercised through Mailpit. Staff recovery, OTP failure/lockout, session expiry, proxy/IP trust, distributed rate limiting and offboarding need dedicated tests. A production proxy must replace untrusted forwarding headers.
- HTTP logs keep correlation IDs and status while redacting URLs, queries, parameters and headers. This keeps verification and recovery material and document names out of request logs.
- Shared authorization eliminates the mismatch between route matching and portal selection for records. Keep scope in database queries and separate read/write permissions as modules expand.
- PDF magic bytes do not prove a file is safe. Use the rollout plan in [Development roadmap](docs/DEVELOPMENT_ROADMAP.md). The filesystem requires a private persistent volume and operational monitoring.
- Existing APIs mix JSON envelopes, bare records, empty successes, status text and binary streams. [API contracts](docs/API_CONTRACTS.md) records current consumers and the standard for future routes.
- The nullable `Lead.message` migration leaves prior rows intact. The older portal-auth migration expects earlier Session rows to be absent or handled before adding its required columns. Review this before upgrading a database that predates that migration. Existing SQL files are unchanged.

## Validation in this workspace

- Frozen dependency resolution (with lifecycle scripts skipped in this restricted workspace) and builds use the pinned pnpm 10 line. Tested Node 24, Next.js 16.4.6, React 19.3.1, Express 5.3.0, Prisma 6.19.3 and Better Auth 1.7.28. Self-hosted packages supply the existing fonts without reaching Google during build.
- `pnpm lint`, `pnpm typecheck` and `pnpm build` passed for both packages. Vitest passed seven backend integration checks (PostgreSQL/Mailpit) and one frontend fixture check.
- Compose validation passed and isolated PostgreSQL 17 and Mailpit started. PostgreSQL accepted all six migration files in order via `psql`. The new column was confirmed nullable. The native Prisma CLI could not fetch its engine checksum (HTTP 403). Backend compilation and HTTP tests used the equivalent generated types and Prisma's official JavaScript engine with its PostgreSQL driver adapter, locally only. Native Prisma generation and migration bookkeeping require follow-up in an environment that can reach the binary host.
- MinIO could not start because the configured image pull was denied. The private object-storage migration remains a plan. No production database or real student data was used.
- Built frontend and API served HTTP successfully. Public pages, anonymous portal redirects, public-site and enquiry rewrites, database-ready HTTP 200, and readiness HTTP 503 with healthy liveness on an unreachable database were checked.

## Phase 1.5 frontend refinement

The public website, auth screens and role-based workspaces use a shared design system, responsive navigation, and contextual loading and feedback states. Existing endpoints provide the enquiry, record, publication and assignment data. See the [UI/UX audit](docs/UI_UX_AUDIT.md) for scope and content boundaries.

## Phase 2 NEET predictor frontend

The public predictor, medical catalogue and cutoff explorer use explicitly synthetic fixtures. College comparison, shortlist and choice order operate locally. PDF reports are downloadable demonstration files, and student history remains temporary. Admin catalogue edits, imports and version restores are simulated within the existing authenticated workspace. See [NEET frontend and integration contracts](docs/NEET_FRONTEND.md).

The predictor also supports a reviewed historical dataset and cohort-based AIR comparison. Historical mode is pending the official 2022–2026 source records. The demo fallback is labelled and kept separate.

## Phase 3 historical NEET foundation

The live NEET surface now reads reviewed PostgreSQL publications, returns explicit insufficient-data responses, and compares completed rounds with published same-cohort ranks. Admin staging, independent approval, publication, rollback and opt-in saved comparisons are implemented. Official acquisition is blocked by HTTP 403 in this workspace. Real data, model evaluation, rule-backed eligibility and forecast release remain pending. See [coverage](docs/NEET_DATA_COVERAGE.md).

## Phase 4 CRM, admissions and staff management

The admin CRM includes lead assignment, verified student conversion, follow-ups, counselling appointments, application and admission tracking, document review, course catalogue maintenance, staff lifecycle, live reporting and an activity log. Counsellors have assignment-scoped queues. Students have a private admissions view. Existing portals and the NEET publication workflow remain available.

Frontend and backend type checking, linting and production builds passed. On disposable PostgreSQL 17, all eight migration files applied in order using `psql`, 14 backend tests passed and 8 frontend tests passed. The backend used a local Prisma JavaScript engine and PostgreSQL adapter because the native engine download was blocked in this workspace. Native Prisma generation and migration bookkeeping still need verification in the target environment.

A production-build browser check verified staff OTP sign-in, CRM lead creation and stage changes, the assigned counsellor queue, revoked access after staff suspension, and the student admissions view across five viewport widths.

See the [Phase 4 CRM audit and operating notes](docs/CRM_PHASE4.md).

## Phase 5 student portal

The portal supports verified-account invitation linking, resumable onboarding, record-driven dashboard and milestones, verified college search and comparisons, persistent shortlist and choice lists, application and admissions tracking, private document status and PDFs, assigned counsellor and callback requests, CRM-backed self-service booking, calendar reminders and persistent notifications.

The follow-up adds staff-issued document checklists and linked replacements, assignment-scoped choice-list sharing, a searchable approved resource library, and sourced calendar deadlines with automatic in-app reminders. Administrators publish approved resources and official dates through **Student publications** in the CRM.

Verified course and fee coverage, privacy and retention policy, age and guardian rules, and native Prisma deployment verification remain release requirements. Phase 3.1 official NEET coverage stays deferred.

See the [Phase 5 architecture and audit](docs/STUDENT_PORTAL_ARCHITECTURE.md) and [verification report](docs/PHASE_5_TEST_REPORT.md).

## Phase 6 counsellor workspace

The counsellor dashboard and assigned-case workspace now provide counselling notes and sessions, student-visible guidance and action tasks, verified college recommendations, choice-order proposals, document requests and feedback, appointment management, discrete availability, and assignment-scoped notifications. The student portal uses the same records for guidance, task actions, documents and calendar. The CRM records counselling activity and keeps final verification and admission confirmation admin-controlled.

See the [Phase 6 audit, API and remaining scope](docs/COUNSELLOR_PHASE6.md).

## Phase 7 public website and CMS

The public website uses approved editable pages, verified directories, anonymized aggregate enquiry reporting and production-host SEO configuration. The editor supports private drafts and previews, publication and withdrawal. Existing CRM, portal and NEET workflows continue to use their existing boundaries. See the [Phase 7 audit, workflow and verification](docs/PUBLIC_SITE_PHASE7.md).

## Phase 8 commercial operations

The public catalogue and authenticated workspaces now support versioned packages, approved agreements, instalments, verified offline payments, receipts, refunds, credits, write-offs, run-time package entitlements and collections reports. The existing booking system reserves and settles session usage. See the [Phase 8 financial rules, access and verification](docs/COMMERCIAL_PHASE8.md).

## Phase 9 engagement

Phase 9 adds membership and moderated community discussions, assignment-scoped messaging and private questions, targeted publications and event registration, approved resource bookmarks and visibility, support tickets, and in-app notices. It extends the existing community, student, resource and notification models. See the [Phase 9 architecture and audit](docs/COMMUNITY_ARCHITECTURE.md) and [test report](docs/PHASE_9_TEST_REPORT.md).

## Phase 10 reporting foundation

The administration workspace now includes live operational reports, date-period comparisons, admission cycle filtering, category breakdowns and audited aggregate CSV exports. Super administrators have a separate cash-collections report sourced from the Phase 8 ledger. See [Phase 10 coverage, metric contracts and open work](docs/ANALYTICS_PHASE10.md). Saved and scheduled reports, additional exports and advanced analytics remain open.

## Phase 9.1 college guidance and workflow simplification

The automated college predictor, its result and history screens, and calculation APIs are retired. Verified historical cutoff browsing, college exploration, shortlisting, manual choice planning and counsellor recommendations remain. Existing data and migrations are preserved. Admin and student navigation was simplified. Client materials have been reviewed privately and publication is pending approval. See the [audit](docs/PHASE_9_1_FEATURE_AUDIT.md), [simplification report](docs/FEATURE_SIMPLIFICATION_REPORT.md) and [content checklist](docs/CONTENT_APPROVAL_CHECKLIST.md).

## Phase 9.1B private media and editorial workflows

Website Content now handles private photos, achievement drafts, and business and contact drafts. Owner approval and consent are enforced by the API. Withdrawn managed photos lose direct public access. The counsellor navigation links directly to the assigned student and CRM queues. Authentic client publication remains pending confirmation. See the [completion matrix](docs/PHASE_9_1B_COMPLETION_MATRIX.md) and [media handover](docs/PHASE_9_1B_MEDIA_AND_HANDOVER.md).

## Phase 9.1 final consolidation

Staff and student dashboards now prioritize daily work from the existing records. The social frontend and endpoints were retired while preserving historical records and notices, private messages, reminders, education resources and support. The final production walkthrough included replacement and archival of published media. See the [final verification report](docs/PHASE_9_1_FINAL_VERIFICATION.md) and [small-team guide](docs/SMALL_TEAM_OPERATIONS.md). Real client content remains pending approval.

## 30 November 2026 acceptance verification

- Current Git baseline is `4cddeaf` on `frontned`. The API binds to loopback by default for local rehearsals. Windows startup and the demo sequence are in [README](README.md#local-client-acceptance-on-windows).
- Native Prisma client generation passed. The configured local PostgreSQL database reported all 14 migrations applied. The same migrations applied successfully to a separate acceptance database. PostgreSQL and Mailpit were healthy; API `/health` and `/ready` returned 200.
- Backend and frontend lint, type checks and production builds passed after Next.js regenerated stale development route types. Two Python tests passed. An early frontend Vitest run passed three tests; repeat Vitest runs were blocked by Windows Application Control denying the installed Rolldown native binding. The full backend suite was not reproduced on this machine.
- Local HTTP checks covered public pages, fictional enquiry submission with idempotent retry, staff OTP, CRM enquiry list, student and counsellor portal APIs, student admissions journey, private PDF access and cross-student denial, CMS business read, and the dated report and CSV. Anonymous protected APIs denied access and retired predictor and social pages returned 404. The prior end-to-end report remains the record for full assignment, appointment, payment and publication lifecycles.
- The repository materials corroborate the brand and Akola location. The local database serves a published WhatsApp field whose client approval still needs confirmation. No content was published during this pass. Course-wise admissions is outside the verified report coverage. Production deployment and full production security verification remain pending.

The supervised acceptance instance uses a separate local database and private storage. Three fictional accounts were provisioned through the existing bootstrap, staff onboarding and student registration flows. The demo homepage, all three authenticated dashboards, operational and finance reports, CSV export and a fictional student receipt were verified. The isolated site has no published student achievements. See [client handover](CLIENT_HANDOVER.md) for the local URLs, restart steps and demonstration sequence.

## Containerized application stack

The root Dockerfile builds separate Next.js and Express targets from the frozen pnpm workspace. The opt-in Compose `app` profile starts PostgreSQL, runs Prisma migrations, checks backend readiness and starts the frontend. Named volumes hold database records, student PDFs and CMS media. See the [Docker setup](README.md#run-the-full-stack-in-docker).

Compose configuration validation passed. Image builds and a container startup smoke test remain unverified because the Windows Docker Desktop Linux engine was unavailable.
