# Permission baseline

| Capability | Student | Counsellor | Admin | Super admin |
|---|---:|---:|---:|---:|
| Own profile and documents | Manage | Assigned view | Manage | Manage |
| Assigned students | — | Manage | Manage | Manage |
| Payments and refunds | Own view | Read if granted | Manage | Manage |
| Communities | Participate | Moderate assigned | Manage | Manage |
| CMS and reports | — | — | Manage if granted | Manage |
| Staff roles and organisation settings | — | — | — | Manage |

Every protected API must perform backend role and resource-level checks. Counsellors are denied access to unassigned students by default. High-risk changes produce immutable audit events.

## Implemented enforcement

`makePortalAuthorization` selects the Better Auth session namespace from the route's declared portal, fetches the current role and verification status from PostgreSQL, and requires enrolled MFA for staff. Non-read operations require the exact configured frontend origin. Protected responses use private/no-store caching. A UI guard does not grant API access.

Student records use the authenticated user ID as the ownership predicate. Counsellor summaries filter by the signed-in counsellor and an active assignment (`endedAt = NULL`). Counsellors have no document download route. Administrators and super admins can read the student directory and documents. Current website publishing and first-super-admin creation produce audit entries. The earlier permission table describes future capabilities where no endpoint exists yet.

For each new operation, declare the portal at registration, check permission before performing work, and add resource scoping to the query or transaction. Use a database-side assignment or ownership predicate for record IDs supplied by a caller. Test anonymous, wrong-role, wrong-owner, and allowed cases. Use narrowly scoped admin permissions when the staff capabilities are formalized.

## Student Phase 5

| Capability | Student | Counsellor | Admin |
| --- | --- | --- | --- |
| Profile draft, shortlist, reminders and notifications | Own records | Existing assigned CRM projections only | Existing CRM projections only |
| Choice lists | Own lists and explicit sharing controls | Read lists shared with their exact active assignment | Existing CRM projections only |
| Document checklist and versions | Own requests and files | Existing CRM projections only | Issue and withdraw requests, review the latest upload |
| Portal publications | Approved resources and published deadlines | Existing CRM access | Approve or withdraw resources and publish or withdraw verified dates |
| Applications, admissions and appointments | Own student-safe projection | Existing assignment scopes | Existing CRM operations |
| PDF download | Own files | Existing permissions | Existing authorized download |
| Booking availability | Published times for active assigned counsellor | Existing CRM scopes | Publish and withdraw unclaimed slots |
| Callback | Submit with consent | Existing assigned lead queue | Existing lead management |

## Counsellor Phase 6

| Record | Access |
| --- | --- |
| Case and private PDF | Verified staff account with the active student assignment. PDF access is audited. |
| Internal notes and structured session fields | Authoring assignment scope. Student endpoints omit these fields. |
| Shared guidance and personal task completion | Only the owning student; completion applies to explicitly student-owned tasks. |
| Preference changes | Counsellor proposes on a shared active-assignment list. Only the owner can apply a current proposal. |
| Appointment and checklist operations | Active assignment. Final document verification and admission confirmation stay admin-controlled. |
| Staff notifications | Exact active assignment; separate from the student inbox. |

## Public website Phase 7

Drafts, publication controls and enquiry aggregates require the admin portal. Writes enforce the configured frontend origin and publication records an audit event. Anonymous API reads expose only live content and verified directory fields. Website intake never exposes Lead contact details publicly. The existing student authorization boundary protects saved colleges.

## Commercial operations

| Role | Commercial access |
| --- | --- |
| Public | Published package descriptions, prices and terms |
| Student | Own agreements, payment claims, authorized receipts, ledger, service reservation and support |
| Assigned counsellor | Service entitlement details, use and scheduling. Financial records are outside counsellor access. |
| Administrator | Package publication, enrolments, amendments, payment recording and verification, receipts, reporting and service reversals |
| Super administrator | Administrator access plus verified refund recording, credits and write-offs |

## Phase 9 engagement

The existing role and assignment gates remain in force. See the [communication permission matrix](COMMUNICATION_PERMISSIONS.md).

## Phase 10 aggregate analytics

Active, verified staff using the MFA-protected admin portal can read and export operational aggregates when they hold the admin or super administrator role. Only super administrators can read and export finance aggregates. Analytics does not grant any additional access to individual operational records. The API audits finance reads and all report exports.

Historical college and cutoff observations are publicly readable once independently approved and published. Their source publication continues to require the staff permissions and independent review documented for the dataset workflow. Phase 9.1 withdraws runtime access to the legacy prediction history.

Phase 9.1B limits CMS media previews, draft editing and submission to verified admin sessions. The owner role approves, publishes, withdraws, unpublishes and archives managed photos and achievements. The public media endpoint serves only the current publication token. See [media permissions and withdrawal](PHASE_9_1B_MEDIA_AND_HANDOVER.md#storage-and-security).
