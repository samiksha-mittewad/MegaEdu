# Phase 9.1 feature audit

| Feature | Existing implementation and dependencies | Decision |
| --- | --- | --- |
| Public website, enquiries, site editor | Published CMS and database-backed enquiry intake | KEEP intake, SIMPLIFY public navigation and treatment of college guidance |
| Student and staff authentication | Separate Better Auth portals, staff OTP, permission checks | KEEP, security-sensitive |
| CRM, students and admissions | Lead assignment, conversion, case tracking, document review, follow-ups, roles | KEEP, organize navigation around daily tasks |
| Counsellor workspace | Assignment-scoped records, availability, manual choices and guidance | KEEP, remove automated-tool links |
| Student portal | Profile, admissions, guidance, documents, appointments, messages and packages | KEEP and simplify primary navigation |
| College and course guidance | Canonical college records, preferences, shortlists, manual recommendations and published historical cutoff observations | KEEP |
| Automated college predictor | Rank input, comparison classifier, sessions, history, demo fixtures and PDF output | REMOVE runtime surfaces and code |
| Predictor data | Saved history references users and dataset versions. Dataset versions, cutoffs and publication records also support factual historical browsing | Preserve data. CLIENT REVIEW REQUIRED for saved history retention and deletion |
| Plans and payments | Versioned agreements, entitlements, collections, receipts and refunds | KEEP, financial and access-sensitive |
| Student outcomes | Verified/published/consent-linked public records and editorial controls | KEEP, pending approved content and media |
| Communication, community and resources | Moderation, support, messages and resource workflows | CLIENT REVIEW REQUIRED before any removal of operational modules |
| Reports | Phase 10 reporting foundation and CRM summaries | KEEP existing reports and role restrictions |
| Storage and background work | Private local document storage and existing notification delivery | KEEP. Approved media ingestion remains an implementation and privacy review item |

Phase 9.1B rechecked these decisions against the working code. See the [updated completion matrix](PHASE_9_1B_COMPLETION_MATRIX.md) and [test evidence](PHASE_9_1B_TEST_REPORT.md).
