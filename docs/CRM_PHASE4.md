# Phase 4 CRM gap analysis

The attached brief ends mid-list under Business overview. This implementation follows the visible product vision and preserves existing public, student, counsellor and NEET workflows.

| Area | Starting state | Phase 4 work |
| --- | --- | --- |
| Enquiries and dashboard | Public submission and recent database totals are implemented. Lead editing, assignment and search are missing. | Searchable leads, controlled pipeline transitions, ownership and conversion. |
| Student records | Self-service academic details, private PDFs and admin directory are implemented. Counsellor assignment is read-only. | Assignment changes, document review and student-scoped applications. |
| Counselling | Existing assignment and meeting tables are partially implemented. | Follow-up tasks, appointments, counsellor queues and workload. |
| Admissions | Verified college directory and NEET catalogue exist separately. Operational application and admission tracking is missing. | Canonical college links, courses and auditable application stages. |
| Team | Better Auth, staff OTP, roles and first-admin bootstrap are implemented. Staff lifecycle is missing. | Super-admin provisioning, controlled role changes and access suspension. |
| Reporting | Live counts and basic CSV export are implemented. | Pipeline, assigned workload and operational CSV. |
| Platform | CMS, source publication controls and NEET no-data behavior are implemented. | Preserve the existing features. |

## Operational workflows

- Administrators can search and assign leads, move them through the enquiry pipeline, and convert them by linking an existing verified student account. Conversion records the link and keeps the enquiry history.
- Staff can track follow-ups, appointments, applications and admission decisions. Application stages follow server-enforced transitions. Staff can maintain the internal course catalogue. CRM-created colleges start outside the published college directory.
- Administrators can review student PDF metadata, use the existing authenticated download endpoint, and record verification decisions. Documents use the existing private filesystem.
- Counsellors can work with their own leads, follow-ups and appointments and with students who have an active assignment to them. Students can see their own applications and appointments at `/student/admissions`. Staff notes stay in the staff workspace.
- Super administrators provision staff using an organisation-controlled mailbox and a mailbox-control confirmation. The staff member sets a password through `/admin/forgot-password` and signs in with email OTP. Suspension revokes existing sessions and releases active work. An ordinary administrator cannot manage staff access.
- The admin overview shows live pipeline totals, counsellor workloads and overdue follow-ups. The CSV export contains aggregate figures. The activity tab shows recorded CRM changes.

## Routes and deployment

| Workspace | Browser route | API prefix |
| --- | --- | --- |
| Admin | `/admin/crm` | `/api/v1/admin/crm` |
| Counsellor | `/counsellor/crm` | `/api/v1/counsellor/crm` |
| Student | `/student/admissions` | `/api/v1/student/crm` |

Follow the README setup, generate Prisma Client, and run `pnpm --filter @megas/backend exec prisma migrate deploy` against the verified database target before deploying the new code. Take an approved backup before updating an existing deployment. The Phase 4 migration is additive and prior SQL migrations are unchanged. Appointment and follow-up forms use India Standard Time.

Use an isolated, migrated database and Mailpit for integration tests. Set `RUN_DB_TESTS=1 RUN_NEET_DB_TESTS=1 RUN_CRM_DB_TESTS=1` and run `pnpm test`. The CRM integration suite uses temporary records.

Appointment bookings and follow-ups are visible in the portal. Automated reminders, calendar integration, finance workflows, malware scanning and private object-storage migration remain outside this implementation. The release continues to use the existing NEET catalogue and publication safeguards.
