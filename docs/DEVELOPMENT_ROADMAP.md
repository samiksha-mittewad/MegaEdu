# Development roadmap

## Before operating with real data

1. Reproduce frozen installation, Prisma client generation and migration deployment with the approved Prisma binary host available. Verify schema drift and restore procedures on a sanitized copy. The old portal-auth migration introduces required Session columns without a backfill. An older populated Session table needs a database-owner-approved preflight and migration strategy before deployment.
2. Validate a pinned, supported S3-compatible image with the deployment registry. Publish an HTTPS reverse-proxy configuration that overwrites forwarded IP headers, keeps the Express listener private, and matches the Better Auth origin. Configure production SMTP, secret rotation, central rate limiting and monitored account recovery.
3. Exercise recovery, verification, session expiration and revocation, staff device trust, role changes and proxy behavior end to end. Keep the student and staff cookies and secrets separate. Evaluate stronger staff MFA and explicit offboarding. Review retention, consent, incident response and access audit requirements before storing student data.
4. Add CI with PostgreSQL and Mailpit integration tests, build and lint gates, plus browser coverage of onboarding and each portal. Add monitored document backup and restore checks.

## Move private documents to MinIO

Current uploads are buffered by Express with an 8 MiB limit, require a PDF filename/header and magic bytes, use a server-generated random key and write a private local file before inserting metadata. Authorization happens in Express. Students can download their own files and administrators can download through their dedicated role-gated route. Files are streamed as attachments with private/no-store caching. Local storage needs a persistent private mount, ownership and backup. It provides no malware scanning, integrity reconciliation or expiry policy. A crash between file write and metadata insert can leave an orphan.

1. Provision a private bucket with public access disabled, encryption, access logs and a dedicated least-privilege service identity. Keep the filesystem mounted read-only during backfill where practical.
2. Introduce a storage-provider interface and explicit provider, scan state and checksum metadata through additive migration. Inventory files and rows, report missing/orphaned entries, and make the copy job idempotent. Verify byte length and a cryptographic checksum before switching each document's read provider.
3. Upload new files to a quarantine prefix, apply size limits, content inspection and malware scanning, then promote approved files. Deny direct access to pending/quarantined objects. Keep student ownership and staff resource checks in the API and audit access without logging student file names or signed URLs.
4. Keep authenticated streaming as an option. For signed downloads, authorize the current session and resource on every issuance, use a short expiry and attachment disposition, and test expiration and revocation assumptions. Treat signed URLs as bearer credentials.
5. Roll out dual reads by provider, reconcile files, test recovery and keep an approved rollback window. Retire the local files only after retention and recovery are confirmed.

## Extend modules after Phase 1

Use the shared portal authorization helper with explicit route-level role gates. Scope Prisma reads and writes to the actor's own records or current assignments in the same query. Grant narrowly defined capabilities as staff operations expand. Add audit events for document review, role changes and content or financial operations. Implement operational modules incrementally, starting with CRM follow-up and assignment management, followed by scheduling, admission workflows, approved content and reporting. Payments, community operations and predictor work require separate implementation and verification.
