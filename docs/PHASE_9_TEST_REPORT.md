# Phase 9 verification

## Build and automated tests

Frontend and backend lint, type checks and production builds passed. All 40 backend and eight frontend tests passed. The five Phase 9 integration cases cover membership approval, post and comment moderation, author privacy, accepted answers, out-of-assignment messaging, private resource attachment withdrawal, bookmarks, announcement targeting, recipient deduplication, opt-out, concurrent registration, protected join links, and support note confidentiality. The existing auth, CRM, NEET, student, counsellor, public site and commercial tests ran with the integration flags enabled.

All 14 SQL migrations applied with `psql` to a disposable PostgreSQL 17 database. The upgrade fixture preserved legacy group, post and approved resource records while keeping them outside public or moderated feeds. Native Prisma deployment was attempted and blocked by HTTP 403 from the engine host. Tests used the temporary Prisma JavaScript client and PostgreSQL adapter. Native deployment and migration bookkeeping still require verification in the target environment.

## Browser, accessibility and performance

Production Chromium verified staff OTP and student registration, public discovery, approved group creation, joining, moderation, acceptance of a group answer, private questions, event registration and gated access, and support-note confidentiality. Widths checked were 320, 390, 768, 1024 and 1440 CSS pixels. The admin and mobile community screenshots use temporary QA fixtures.

A keyboard and DOM smoke check verified Space opens the mobile menu, Escape dismisses it and restores focus, public resource search has an associated label, and heading and breadcrumb semantics are present. This was a focused check and a formal accessibility audit remains open.

Local full-response timing, median of five loopback requests against the production-mode build with isolated data. These results do not measure production network or browser rendering.

- /communities median local full-response time across 5 requests: 14 ms
- /education-resources median local full-response time across 5 requests: 10 ms
