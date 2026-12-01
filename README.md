# MEGA'S Education Platform

Production-oriented monorepo foundation for the public website, student portal, community, and admin/counsellor management platform.

## Quick start

### Run the full stack in Docker

Start Docker Desktop or Docker Engine with Docker Compose v2.24 or later. From the repository root, create a private `.env.docker` file with distinct `SESSION_SECRET` and `STAFF_AUTH_SECRET` values of at least 32 characters. For registration, password recovery and staff OTP, add `BREVO_API_KEY`, `BREVO_SENDER_EMAIL` and optionally `BREVO_SENDER_NAME` using a verified sender.

```powershell
docker compose --profile app up --build frontend
```

This starts PostgreSQL, applies Prisma migrations in a one-shot container, then starts Express and Next.js. Open `http://localhost:3000` and check `http://localhost:4000/ready`. If port 3000, 4000 or 5432 is already occupied, stop the conflicting local service before starting this stack.

For a fresh local database, set `BOOTSTRAP_ADMIN_EMAIL` and `BOOTSTRAP_ADMIN_PASSWORD` in `.env.docker`, then run `docker compose --profile app exec backend pnpm exec tsx src/bootstrap-admin.ts`. Remove the bootstrap values afterward and recreate the backend with `docker compose --profile app up -d frontend`. The script reads the values from the running container, so recreate the backend after adding them if it was already running.

`docker compose --profile app down` stops the stack and preserves the PostgreSQL, document and CMS media volumes. The `app` profile uses local database credentials and loopback host ports. Netlify and Render deployments use their existing platform configuration. For a separate frontend image deployment, supply its API origin via the Docker build argument `API_URL`.

### Run Next.js and Express directly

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

Use **Website Content → Photos and achievements** for private photo uploads, review, publication and withdrawal. Keep consent evidence in restricted storage and record its reference in the CMS. Configure `WEBSITE_MEDIA_DIR` on a private writable volume for deployment. See the [media and content handover](docs/PHASE_9_1B_MEDIA_AND_HANDOVER.md).

### Production readiness

All supplied credentials are local-development placeholders. Authentication, staff MFA, object-storage authorization, malware scanning, legal policies and payment audit controls must pass the documented production-readiness gates before launch.

## NEET historical data

Apply the additive migrations with `pnpm --filter @megas/backend exec prisma migrate deploy`. Start the frontend and backend with `pnpm dev`. Published observations are available at `/neet-cutoffs` and `/medical-colleges`. Staff manage verified sources at `/admin/historical-cutoffs`. Admissions guidance and student choice lists remain available in their existing portals. See [data pipeline](docs/NEET_DATA_PIPELINE.md), [coverage](docs/NEET_DATA_COVERAGE.md) and [admin import](docs/NEET_ADMIN_IMPORT_GUIDE.md).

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

## Updates, messages and reports

Open **Updates and messages** from the portal navigation. Public approved resources are at `/education-resources`. Social discovery and discussions have been retired. Reports and aggregate CSV exports are at `/admin/analytics`. Finance reports require a super administrator. See the [small-team guide](docs/SMALL_TEAM_OPERATIONS.md) and [reporting notes](docs/ANALYTICS_PHASE10.md).

## Local client acceptance on Windows

Use `pnpm.cmd` in PowerShell. Keep the existing `apps/backend/.env` if it already points to the approved local database and SMTP service. Set `FRONTEND_URL=http://localhost:3000`, keep the API on its default loopback bind, and use private writable directories for `STUDENT_DOCUMENT_DIR` and `WEBSITE_MEDIA_DIR`. Set the frontend shell's `API_URL` to `http://127.0.0.1:4000`. `.env.example` lists the configuration keys. The local filesystems serve student documents and CMS media, so MinIO is optional for acceptance.

```powershell
docker compose up -d --wait postgres mailpit
pnpm.cmd install --frozen-lockfile
pnpm.cmd db:generate
pnpm.cmd --filter @megas/backend exec prisma migrate status
```

For a fresh isolated acceptance database, apply the checked-in migrations with `pnpm.cmd --filter @megas/backend exec prisma migrate deploy` after confirming the datasource. For an existing database with pending migrations, verify the target and backup before applying changes.

Start `pnpm.cmd --filter @megas/backend dev` in one terminal. In another terminal run:

```powershell
$env:API_URL = 'http://127.0.0.1:4000'
pnpm.cmd --filter @megas/frontend dev --hostname 127.0.0.1
```

Open `http://localhost:3000` and verify `http://127.0.0.1:4000/health` and `/ready`. Mailpit is at `http://127.0.0.1:8025`. Use authorized test accounts and fictional records. Submit an enquiry, sign in with staff OTP, find it in CRM, assign the student, and open the counsellor and student dashboards. Walk through an appointment, admission status update, document review, verified offline payment and receipt. Finish with a private Website Content draft and a dated Reports CSV. Public client photos, achievements and contact details require approval before publication.

To rehearse with production artifacts, set `API_URL` as above and run `pnpm.cmd build`. Stop the development servers, then run `pnpm.cmd --filter @megas/backend start` and `pnpm.cmd --filter @megas/frontend start --hostname 127.0.0.1` in separate terminals. For an authorized production rollout, configure the approved HTTPS public origin as `FRONTEND_URL` and `SITE_URL`, authenticated SMTP, distinct managed authentication secrets, a backed-up PostgreSQL database and private persistent storage. Set `API_URL` to the private backend origin before building. Keep both processes behind the HTTPS reverse proxy and verify readiness and authenticated access through the proxy.
