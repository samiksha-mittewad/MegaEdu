# MEGA'S Education Platform

Production-oriented monorepo foundation for the public website, student portal, community, and admin/counsellor management platform.

## Quick start

Use Node.js 22.12+ or 24, pnpm 10.28.0 (see `packageManager`) and Docker Compose.

1. Copy `.env.example` to `apps/backend/.env`. Generate distinct 32-character or longer random values for `SESSION_SECRET` and `STAFF_AUTH_SECRET`. Keep `DATABASE_URL` and SMTP settings aligned with Compose.
2. Run `pnpm install --frozen-lockfile`. Prisma uses its official binary and checksum host, `binaries.prisma.sh`.
3. For local development, start PostgreSQL and Mailpit with `docker compose up -d --wait postgres mailpit`. The app uses local private document storage. Start MinIO separately when validating the planned object-storage work.
4. Run `pnpm db:generate`, then `pnpm --filter @megas/backend exec prisma migrate deploy` to apply checked-in migrations. For an existing installation, verify the target, take an approved backup and review migration compatibility first. Use `pnpm db:migrate` for authoring migrations on an isolated development environment.
5. Run `pnpm dev`. The frontend defaults to port 3000 and the API to 4000. If you change ports, align `API_URL` on the frontend and `FRONTEND_URL` on the backend. Mailpit uses port 8025.

`GET /health` probes the API process and `GET /ready` probes PostgreSQL. Store uploaded documents on a private writable path outside any public tree using `STUDENT_DOCUMENT_DIR`.

### Checks

Run `pnpm lint`, `pnpm typecheck` and `pnpm build` after generating the Prisma client. To run the complete test suite, export `RUN_DB_TESTS=1` and `DATABASE_URL` for an isolated, migrated development database, then run `pnpm test`. Start Mailpit and export its SMTP settings if they differ from the defaults. Set `TEST_MAILPIT_URL` for a non-default Mailpit HTTP address. The integration suite generates synthetic accounts, uses a temporary document directory and cleans up its own accounts and enquiries. With the opt-in disabled, the backend integration tests are skipped and the frontend fixture check runs.

Read [implementation status](IMPLEMENTATION_STATUS.md), [API contracts](docs/API_CONTRACTS.md) and the [development roadmap](docs/DEVELOPMENT_ROADMAP.md) for verified behavior and production gaps.

## Authentication portals

Students use `/register` and `/login`. Staff use `/admin/login`. Local verification, password recovery and staff sign-in codes are delivered to Mailpit. For production, configure authenticated SMTP, use an HTTPS `FRONTEND_URL`, and keep the Express API behind the site proxy.

To create the first super administrator, provide `BOOTSTRAP_ADMIN_EMAIL` and `BOOTSTRAP_ADMIN_PASSWORD` through the backend process environment or a secret manager. Use an organisation-controlled mailbox and a password of at least 16 characters. Run `pnpm --filter @megas/backend exec tsx src/bootstrap-admin.ts` and clear the bootstrap variables afterwards. The command refuses to create another super administrator once one exists.

## Publishing previous results

Place approved portraits in `apps/frontend/public/results/` using neutral filenames. Run `pnpm --filter @megas/backend exec prisma studio` locally and create a `SuccessStory` record with the student's approved display name, verified result, course, college, year and photo path such as `/results/approved-portrait.webp`. Record the permission reference and verification timestamp before setting the status to `PUBLISHED`. Keep supporting consent documents private. Only copy approved files into the public directory.

### Production readiness

All supplied credentials are local-development placeholders. Authentication, staff MFA, object-storage authorization, malware scanning, legal policies and payment audit controls must pass the documented production-readiness gates before launch.

## NEET historical data

Apply the additive migrations with `pnpm --filter @megas/backend exec prisma migrate deploy`. Start the frontend and backend with `pnpm dev`. The NEET predictor at `/neet-college-predictor` reads the currently approved PostgreSQL dataset. The admin workspace is at `/admin/neet-predictor`. See [data pipeline](docs/NEET_DATA_PIPELINE.md), [coverage](docs/NEET_DATA_COVERAGE.md) and [admin import](docs/NEET_ADMIN_IMPORT_GUIDE.md).

## Admin CRM

Sign in at `/admin/login` and open `/admin/crm`. Counsellors use `/counsellor/crm`, and students can review their own records at `/student/admissions`. Apply the CRM migration before running these workspaces. See the [Phase 4 CRM audit and operating notes](docs/CRM_PHASE4.md).

## Student portal

After onboarding a local database with the checked-in migrations, open `/student/dashboard` with a verified student account. See the [student guide](docs/STUDENT_USER_GUIDE.md) and [student API contracts](docs/STUDENT_API_CONTRACTS.md). To run the Phase 5 database tests, use a migrated isolated database and set `RUN_STUDENT_DB_TESTS=1` alongside the existing integration suite flags.

## Counsellor workspace

Sign in with staff OTP and open `/counsellor/dashboard`. Assign student cases through admin CRM before using the case workspace. See [Phase 6 counsellor workflows and API](docs/COUNSELLOR_PHASE6.md). The Phase 6 integration checks use the existing `RUN_STUDENT_DB_TESTS=1` flag.

## Public website and content editor

Set `SITE_URL` to the approved public origin to enable the sitemap and canonical URLs. Apply the checked-in migrations before serving the full site. Administrators can publish approved content at `/admin/content`. See [Phase 7 operating notes](docs/PUBLIC_SITE_PHASE7.md) for editorial controls, supported routes and remaining production approvals.

## Commercial operations

After deploying the checked-in migrations, open `/admin/commercial` with an authorized staff account. The public catalogue is at `/counselling-packages`, and students see their own agreements at `/student/packages`. Payment verification can require a second administrator globally or by method. See [Phase 8 operating notes](docs/COMMERCIAL_PHASE8.md).

## Community and communication

Apply the latest migration, then open `/admin/engagement`, `/student/community` or `/counsellor/communications` with the applicable account. Public discovery is at `/communities` and `/education-resources`. See the [community audit and migration notes](docs/COMMUNITY_ARCHITECTURE.md) and [communication guide](docs/COMMUNICATION_USER_GUIDE.md).
