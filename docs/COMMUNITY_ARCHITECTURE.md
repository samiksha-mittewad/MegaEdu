# Phase 9 community and engagement

## Starting audit

Community and CommunityPost were schema-only, with a public homepage teaser. The student portal already had an approved resource directory, Better Auth sessions, appointment reminders and a persistent student notification inbox. Counsellor communications were limited to action-plan guidance and assignment-scoped alerts. Website content, finance, published NEET data and private document storage already had independent authorization. The server runs a small deadline reminder worker.

Implementation order prioritizes membership boundaries, moderated discussions, exact-assignment messaging, support, publication and event workflows, then integration and verification. Phase 3.1 remains deferred.

The additive migration `20261129070000_engagement` extends Community, CommunityPost, StudentProfile, StudentResource and StudentNotification. New relational records cover membership, moderated comments and reports, messages, timed publications, event registrations, bookmarks, support tickets and replies. Existing posts without a moderation state remain out of the new feeds. Existing approved library records inherit student-only visibility until explicit public release.

Apply the checked-in migrations using the README deployment procedure. The backend features live in `apps/backend/src/modules/engagement`, UI in `apps/frontend/src/features/engagement`, and regression coverage in `apps/backend/tests/engagement-phase9.test.ts`. See the [API contracts](ENGAGEMENT_API_CONTRACTS.md) and [verification report](PHASE_9_TEST_REPORT.md).

## Release readiness

Staff can test the core workflows on a migrated environment. Client approval is still required for moderation policies, safeguarding and guardian procedures, retention, resource sources and event providers. Messaging is limited to the in-app assignment relationships and approved resource links. External campaigns and provider delivery, binary attachments, a dedicated moderation role, delegated support escalations and response targets, automated waitlists, and scheduled retention enforcement remain open. Phase 10 has not started.
