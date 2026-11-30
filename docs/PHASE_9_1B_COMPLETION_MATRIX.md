# Phase 9.1B completion matrix

| Requirement | Phase 9.1B status | Decision and evidence |
| --- | --- | --- |
| Retire predictor routes, calculation services, history, PDF, demo and evaluation tooling | Completed and verified | Keep only the factual cutoff pipeline and verified catalogue. Inactive saved history is retained pending approved disposal. |
| Preserve business records and applied migrations | Completed and verified | Keep. No new migration, data cleanup or deployment. Tests used isolated PostgreSQL and synthetic data. |
| Audit architecture, dependencies, jobs and feature fit | Completed and verified | Keep Next, Express, Prisma, PostgreSQL, Better Auth and pnpm. Keep authentication, protected documents and notification jobs. Remove predictor-only tooling and unused spreadsheet package. |
| Admin dashboard and daily CRM | Partially implemented | Keep document, enquiry, admissions and staff workflows. Secondary tools are grouped. Website settings moved to Website Content. The operational dashboard and reporting summary still partly overlap. |
| Counsellor daily workspace and assignment scope | Completed and verified | Direct links for dashboard, students, enquiries, follow-ups, appointments and profile. Appointment availability and case tools remain. Regression cases check unrelated records and finance permissions. |
| Student workspace | Partially implemented | Keep grouped college planning and essential admissions and document sections. Review community use before retiring existing records or routes. |
| Reconcile follow-up, task and notification workflows | Partially implemented | Keep lead callbacks and student case tasks because their subjects and permissions differ. Retain delivery jobs and receipts. Further inbox consolidation requires usage review. |
| Communications, announcements, community and support | Blocked by client approval | Keep private messages, announcements and case reminders. Review group moderation and the usage/retention consequences before retiring social features. Approved phone, email and WhatsApp render from the published contact record. |
| Custom role builder, employee scores and gamification | Not applicable | No such active module found. Retain owner permissions for security-sensitive tasks. |
| Plans, payment verification and receipts | Completed and verified | Keep audited paise ledger. UAT verified payment and receipt using the existing commercial module. College tuition remains separate in the catalogue. |
| Simplified reporting | Partially implemented | Keep operational reports and existing financial boundaries. Additional consolidation is outside the verified changes. |
| Business and contact draft, preview, publish and unpublish | Completed and verified | One Website Content entry. Public endpoint visibility was checked before publishing, after publishing and after unpublishing. |
| Leadership, services, FAQs and admission updates | Partially implemented | Existing editorial CMS is available for these pages. Public rollout, approved copy and streamlined preset forms for every service category remain open. |
| Private achievement drafts and optional fields | Completed and verified | Existing ten transcriptions remain restricted. Idempotent importer tested with fictional records. Optional course/year stay unknown. |
| Real legal details, contact selection, leadership, photos and stories | Blocked by client approval | Materials remain private. Verify business details, content rights and guardian consent before publication. |
| Upload, preview, validate, decode, re-encode and quarantine | Completed and verified | Authorized private originals, authenticated WebP preview, signature and decoded format checks. Isolated browser upload and backend tests passed. |
| Media and achievement approval, publishing, replacement and archival | Partially implemented | Backend lifecycle enforced and tested through publishing and withdrawal. Replacement uses a newly reviewed upload and an association edit. Browser did not exercise replacement and archive. |
| Withdrawal and old public URL revocation | Completed and verified | Public records and managed image references are removed on read. Old direct URL returns 404. Publish requires renewed approval. Legacy static media and external copies are documented exceptions. |
| Public layout, authentic gallery and verified outcomes | Partially implemented | Text-led layouts show no invented results; managed photos use revocable links. Approved content and complete visual overhaul remain open. |
| Full enquiry-to-withdrawal workflow | Completed and verified | Mixed Chromium and HTTP automation used real auth, production frontend/backend, approved synthetic test evidence and persistent isolated data. |
| Responsive, accessibility and performance evidence | Partially implemented | CMS widths checked in Chromium. Local request timings recorded. A full accessibility audit and controlled before-and-after performance comparison remain open. |
| Handover and current media/storage docs | Completed and verified | Updated docs and screenshots identify actual behavior and pending client approvals. |
