# Student portal and repository audit

| Area | Starting state |
| --- | --- |
| Better Auth | Verified student registration, login, recovery and logout already work. Staff authentication has its own boundary. |
| CRM identity | Staff can convert a lead to an existing verified account. Profiles are keyed uniquely by user. There is no independent offline student identity or invitation record. |
| Profile | Academic percentage, exam and location already persist. Guided onboarding and preferences are missing. |
| Journey | CRM exposes owner-only applications and meetings. Dashboard next steps are static. Preparation checklist is browser-local. |
| Colleges | Verified public directory and a SavedCollege table exist. The NEET planning tools are browser-local. |
| Documents | Owner-authorized PDF upload/download and staff review exist. Student review feedback is missing. |
| Counselling | Active assignments and staff-created meetings exist. There is no availability calendar or public slot policy. |
| Notifications and support | Public enquiry intake and CRM audit history exist. Student reminders and read state are missing. |
| Resources | The public CMS and guidance pages exist. No published resource article model exists. |

Implementation order is ownership and additive schema, journey and planning API, portal UI, regression checks and operating notes. Phase 3.1 remains deferred.

## Delivery inventory

| Area | Files |
| --- | --- |
| Database | `apps/backend/prisma/schema.prisma` and `migrations/20261129020000_student_portal/migration.sql` |
| Backend | `src/modules/student/routes.ts`, `invitation.ts`, shared CRM `scheduling.ts`, existing CRM routes, app registration and SMTP export |
| Frontend | `src/features/student-portal/`, protected `student/[section]/page.tsx`, portal shell and styles, Next.js rewrite, CRM leads and appointments controls |
| Tests | `apps/backend/tests/student-phase5.test.ts` |
| Contracts and operations | [API contracts](STUDENT_API_CONTRACTS.md), [CRM integration](STUDENT_CRM_INTEGRATION.md), [verification report](PHASE_5_TEST_REPORT.md) |

## Migration and rollout

Run `pnpm db:generate` and `pnpm --filter @megas/backend exec prisma migrate deploy` following the repository backup and target checks. The additive migration extends StudentProfile and SavedCollege, creates reminder, choice, notification and slot tables with keys and indexes, and installs transaction-bound notification triggers. Existing CRM, authentication and document records stay in place. Invitation metadata uses the existing Verification table and a dedicated identifier namespace.

Further rollout depends on production validation of native Prisma migration bookkeeping, SMTP, data retention and age and guardian consent policy. Official admission calendar sources, reviewed resource publications and verified college fee/course coverage remain prerequisites for those features.

The follow-up migration `20261129030000_student_workflows` creates document requirements, approved resource and official deadline records. It adds private PDF version links, assignment-scoped sharing, and a uniqueness key for one reminder per student and official deadline. The reminder worker runs in the Express server process. It retries transient errors on the next tick and needs neither a browser nor an additional service while the API runs.
