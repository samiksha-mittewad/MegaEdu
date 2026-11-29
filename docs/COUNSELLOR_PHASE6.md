# Phase 6 counsellor workspace

## Starting audit

| Module | Starting state |
| --- | --- |
| Authentication and assignments | Working Better Auth staff OTP and CRM role checks. Assigned student list exists. |
| Leads and follow-ups | Working assigned lead queue and lead-linked follow-ups. |
| Student workspace | Partial basic CRM list. No consolidated assigned case workspace. |
| Applications and admissions | Shared records and stage rules exist. Counsellors can read assigned cases through CRM. |
| Sessions, guidance, action plans and recommendations | Meeting bookings work. Structured counselling records and student responses are missing. |
| Documents | Private upload and download, checklist and version chains work. Counsellor delegation is missing. |
| Preferences | Student-owned lists and exact-assignment read sharing work. Proposed changes are missing. |
| Calendar and availability | Shared appointments and discrete slots exist. Admin publishes slots. |
| Resources and NEET | Approved resource library and publication-gated predictor exist. Official Phase 3.1 data remain deferred. |

Implementation order is active assignment scope, case and scheduling services, staff and student surfaces, then migration and regression checks. The attached brief ends during the calendar API section.

## Workflows

- `/counsellor/dashboard` shows assigned students and leads, upcoming appointments, open lead follow-ups, recent student responses and a task queue. Metrics count assigned records and completed appointments. They do not attribute admission outcomes to an individual counsellor.
- `/counsellor/crm` continues to provide the assigned lead and lead follow-up flows. The student list links to `/counsellor/students/:id`.
- The case page shows verified contact email, student-reported academics and preferences, the shortlist, explicitly shared choice lists, case records, documents, applications, appointments, and activity. Counsellors can open the source-backed college directory or the existing public NEET tools. Phase 3.1 official data remain deferred.
- Guidance records support private notes, appointment-linked session summaries, action plans and tasks, recommendations and preference proposals. Staff choose visibility explicitly. A student receives only the shareable title, body and applicable task, plan or recommendation fields. Structured internal session assessments and notes stay outside the student projection.
- Students can complete student-owned tasks, respond to shared recommendations or add a recommendation to their shortlist. A structured preference proposal reorders existing choices only after the student accepts it. The transaction checks the exact current list against the proposal snapshot and rejects stale proposals.
- Counsellors request documents, add student-visible feedback and request replacements for eligible files. Private downloads recheck the active assignment and are audited. Final verification and rejection remain with admins.
- Case appointments reuse CRM meetings and their statuses. Staff can publish and withdraw discrete unbooked slots, schedule and reschedule assigned cases, and record attendance after the appointment begins. Scheduling checks student and counsellor overlap transactionally. The student calendar and notification center read the same records.
- Notification records are written with the source transaction for assignments, uploads, status changes and student responses. The staff inbox filters by the active assignment, exposes read and unread views, and links to the case. Student inbox queries exclude staff-recipient rows. Admin CRM activity includes counselling events.

## API and deployment

Counsellor routes use the existing staff session and same-origin write checks. They are mounted under `/api/v1/counsellor/crm/workspace`.

| Paths | Operations |
| --- | --- |
| GET /dashboard, /students, /students/:id | Assignment-scoped overview, paginated directory and case detail |
| GET /colleges, /courses, /resources | Verified colleges, active CRM courses and approved resources |
| POST /students/:id/entries, PATCH /entries/:id | Record guidance, share, unshare, archive, complete or reopen tasks |
| POST /students/:id/requirements, PATCH /students/:id/documents/:documentId | Request a document, publish feedback or request replacement |
| POST /students/:id/applications | Create a CRM preparation record at the exploring stage |
| POST /students/:id/appointments, PATCH /students/:id/appointments/:meeting | Schedule, reschedule, cancel or record attendance |
| GET and POST /availability, DELETE /availability/:id | Read, publish and withdraw own unbooked slots |
| GET /notifications, PATCH /notifications/:id, POST /notifications/read-all | Read and mark assignment-scoped notices |
| GET /api/v1/records/counsellor/documents/:id | Authorized attachment download with audit |
| GET /api/v1/student/portal/guidance/entries, PATCH /api/v1/student/portal/guidance/entries/:id | Owner-only guidance and permitted actions |

The additive migration `20261129040000_counsellor_workspace` adds guidance records, student-visible document feedback, a nullable counsellor-assignment recipient for notifications, and transaction-bound notification triggers. Apply it using the standard Prisma deployment workflow on the target database following the backup checks in the README.

## Remaining scope

Recurring availability rules, leave calendars and buffers, per-application official references and deadlines, expanded professional profile editing, date-range performance charts, and contact delivery integrations remain open. Choice proposals support a new order for existing items and written guidance. Direct proposal insertion of new colleges and export of proposed preference lists remain open. Staff alerts are in-app. There is no scheduled follow-up digest or automated email or WhatsApp delivery. Counsellors can use the existing NEET publication views without attaching a predictor run to a case.

## Verification

- Backend and frontend lint, TypeScript, and production builds passed. The isolated PostgreSQL suite passed 26 tests across six backend test files. All eight frontend tests passed.
- Integration checks covered assignment revocation, student-safe note and session projection, task completion permissions, recommendation responses, notification read scope, preference acceptance and stale-list rejection, shared CRM appointments, and application preparation permissions.
- Production Chromium used staff OTP and verified student sessions to check the case workspace, internal versus shared guidance, student task completion, document request and appointment visibility, staff notification read state, and access removal after reassignment. Dashboard and case layouts were checked at 320, 390, 768, 1024 and 1440 CSS pixels.
- All eleven SQL migrations applied in order to disposable PostgreSQL 17 with `psql`. Native Prisma deployment verification remains blocked by HTTP 403 from the Prisma engine host. Tests used the temporary Prisma JavaScript client and PostgreSQL adapter described in the Phase 5 report.
