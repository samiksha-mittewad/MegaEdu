# API contracts

Next.js serves the UI and rewrites same-origin enquiry, public-site, admin-site, records and Better Auth requests to Express. Server Components call Express directly for portal summaries and public results. The API is the authorization boundary.

## Existing contracts

| Method and path | Authorization | Successful response |
| --- | --- | --- |
| GET /health | Public | 200 with `success` and `data.status`/timestamp. Process liveness only. |
| GET /ready | Public probe | 200 with `data.status: "ready"` after PostgreSQL answers a probe. 503 with `DATABASE_UNAVAILABLE` otherwise. |
| POST /api/v1/enquiries | Public | 201 with `data.reference`. Accepts name, email, phone, exam and optional message. A trimmed blank or omitted message is stored as NULL. Invalid fields return 422. |
| GET /api/v1/results | Public | 200 envelope with up to 100 published results whose verification date and consent reference meet the query conditions. |
| GET /api/v1/public/site | Public | Bare object with `content`, `colleges`, and `outcomes`. |
| PUT /api/v1/admin/site | Admin or super admin, verified staff session and trusted mutation origin | 204 after atomic content publication and an audit event. |
| GET /api/v1/portal/:portal | Student, admin/super admin, or counsellor as specified by the portal | Bare dashboard-specific object. |
| GET /api/v1/records/admin/students | Admin or super admin | Bare array. With pagination, the 21st row signals there is another page of 20. |
| GET /api/v1/records/student/profile | Student | Bare profile object with document metadata, or JSON null for a new student. |
| PUT /api/v1/records/student/profile | Student with trusted mutation origin | 204 after upsert. |
| POST /api/v1/records/student/documents | Student with trusted mutation origin | 201 with the legacy status text. Raw PDF up to 8 MiB, with a validated `X-File-Name` header. |
| GET /api/v1/records/{student,admin}/documents/:id | Owning student, or verified admin/super admin on the admin route | PDF attachment with private, no-store caching. Unknown or inaccessible document IDs return 404 after authentication. |
| /api/auth/{student,staff}/* | Better Auth | Better Auth's native bodies, cookies and redirects. |

Protected app routes use 401 for a missing session and 403 for the wrong role or mutation origin. Several existing routes return status text on errors. Invalid JSON and oversized bodies return the application error envelope with 400 and 413 respectively. The SPA and API clients should branch on HTTP status before decoding.

## Standard for new application endpoints

- Use `{ "success": true, "data": ... }` for JSON success and `{ "success": false, "error": { "code": "...", "message": "..." } }` for JSON errors. Add optional validation details with safe field names and machine-readable codes. Omit values, stack traces and internal identifiers.
- Use 200 for successful reads and updates, 201 for creation, and 204 for intentionally empty responses. Keep binary downloads and redirects in their native formats.
- Use 400 for malformed input, 401 for missing or expired authentication, 403 for insufficient permission, 404 for absent or intentionally hidden resources, 409 for conflicts, 413 for size limits, 422 for semantic validation, 429 for rate limits and 503 for unavailable dependencies.
- For new pagination, put explicit cursor/continuation metadata in the response. Keep request correlation in the `X-Request-ID` header and return UTC ISO timestamps.
- Keep existing v1 success shapes and Better Auth protocol stable. Introduce a versioned endpoint or opt-in representation before migrating a consumer that relies on a legacy payload. Add contract and authorization tests when adding a route.

### Administration analytics

See the [Phase 10 analytics contracts](ANALYTICS_PHASE10.md#api-and-permissions) for the report catalogue, date range and admission-cycle filters, response and CSV formats, and the super administrator finance boundary.

### Phase 9.1 retirement

The automated `POST /api/v1/neet/predict` and student prediction history routes are retired and return 404. Factual catalogue, published cutoff, comparison, shortlist and independently reviewed historical publication endpoints remain available. See [Predictor removal](PREDICTOR_REMOVAL_REPORT.md).

### Phase 9.1B Website Content

See [private media, business draft and publication contracts](PHASE_9_1B_MEDIA_AND_HANDOVER.md#routes).

### Phase 9.1 final portal and communication changes

A verified portal session returns actor information. The administration shell requests `GET /api/v1/portal/admin?dashboard=1` for its bounded workload metrics and associated queues. Without the dashboard parameter, the shell returns a null workload. The student journey now returns actual remaining upload requests and the next scheduled meeting. The counsellor dashboard returns recent active assignments alongside actionable queues.

Community discovery, membership, discussion and moderation endpoints are retired. Existing announcements, notifications, private correspondence and support remain. Historical audience memberships are preserved for previously published announcements.
