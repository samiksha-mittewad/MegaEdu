# MEGA’S Education client acceptance handover

## Sign in locally

Use `http://127.0.0.1:3002` on the demo computer. Use a separate browser profile or sign out between roles. Passwords are in `apps/backend/.private-documents/acceptance-logins.json`. Keep that file local and share the credentials only with the supervised demo operator.

| Role | Email | Sign-in and destination |
| --- | --- | --- |
| Demo admin with finance access | `megaedu-demo-admin@example.test` | `/admin/login` → `/admin/dashboard` |
| Demo counsellor | `megaedu-demo-counsellor@example.test` | `/admin/login` → `/counsellor/dashboard` |
| Demo student | `megaedu-demo-student@example.test` | `/login` → `/student/dashboard` |

For staff, enter the password and request the sign-in code. Open Mailpit at `http://127.0.0.1:8025`, filter by the exact demo email, and open the newest **MEGA’S Education staff sign-in code** message. Enter the six-digit code on the sign-in screen. The demo student’s email is already verified.

## Suggested walkthrough

1. Open the homepage and Services. Submit an enquiry with an `example.test` email and a `DEMO` name if a live intake example is needed.
2. In `/admin/crm`, find **DEMO Kiran Example** for the pending enquiry and follow-up, and **DEMO Asha Example** for the converted case, counsellor assignment, application and appointment.
3. Open the counsellor dashboard for the assigned case. Open the student dashboard and `/student/admissions` for the student view.
4. Open `/admin/commercial` or `/student/packages` for the fictional agreement, confirmed payment and receipt. The sample figures are fictional and have no connection to actual fees.
5. Open `/admin/content` to show draft and approval controls. Use a private fictional draft if needed. Open `/admin/analytics`, set a date range that includes the seed date, and show the operational report, Finance and CSV export.

The release includes enquiries, CRM and follow-ups, role-based portals, admissions, appointments, private documents, offline payments and receipts, Website Content, private media and aggregate reports. The automated predictor is retired. The demo database and private storage are dedicated to acceptance. Do not upload real records or publish client media during the demo.

## Restart on Windows

Run from the repository root. PostgreSQL and Mailpit are loopback-only. The acceptance database already has the checked-in migrations.

```powershell
docker compose up -d --wait postgres mailpit
$line = Get-Content apps/backend/.env | Where-Object { $_ -match '^DATABASE_URL=' } | Select-Object -First 1
$db = [UriBuilder]::new(($line -replace '^DATABASE_URL=','').Trim().Trim([char]34,[char]39))
if ($db.Host -notin @('localhost','127.0.0.1') -or $db.Port -ne 5432) { throw 'Expected local PostgreSQL' }
$db.Path = '/megaedu_acceptance_20261130'
$env:DATABASE_URL = $db.Uri.AbsoluteUri
$env:FRONTEND_URL = 'http://127.0.0.1:3002'
$env:HOST = '127.0.0.1'
$env:PORT = '4002'
$env:SMTP_HOST = '127.0.0.1'
$env:SMTP_PORT = '1025'
Remove-Item Env:SMTP_USER,Env:SMTP_PASSWORD,Env:SMTP_SECURE -ErrorAction SilentlyContinue
$env:STUDENT_DOCUMENT_DIR = Join-Path (Get-Location) 'apps/backend/.private-documents/acceptance'
$env:WEBSITE_MEDIA_DIR = Join-Path (Get-Location) 'apps/backend/.private-media/acceptance'
pnpm.cmd --filter @megas/backend exec tsx src/server.ts
```

In a separate terminal, run:

```powershell
$env:API_URL = 'http://127.0.0.1:4002'
pnpm.cmd --filter @megas/frontend dev --hostname 127.0.0.1 --port 3002
```

Check `http://127.0.0.1:4002/health` and `http://127.0.0.1:4002/ready` before accepting users.

## Before production

- Obtain approval for contact details, legal identity, service wording, photos and achievements. Keep consent evidence private and restrict publication to approved records.
- Configure an authorized HTTPS reverse proxy, approved public origin, authenticated SMTP, managed secrets, backed-up PostgreSQL and persistent private storage. Validate the target and backup before applying migrations. Review production access, malware scanning, recovery and retention controls.
- Run the full integration suite on an approved machine. Windows Application Control blocked repeat Vitest runs in this workspace. Production deployment and full accessibility and performance verification are pending.
