# Phase 9.1 test report

- Backend and frontend TypeScript and ESLint passed. Backend TypeScript build and Next.js production build passed. pnpm 10.28.0 validated the frozen lockfile offline after removing the unused spreadsheet-import dependency.
- Vitest passed 46 backend tests against isolated PostgreSQL and Mailpit and three frontend tests. Two Python source-pipeline tests passed. The historical publication tests exercised independent approval, published source records and retired API access.
- HTTP smoke checks on the production build returned 200 for the homepage, public college directory, medical college explorer and cutoff browser. The retired public form, results page, staff predictor URL and history API returned 404. A single local smoke pass measured about 231 ms for the first homepage request, 44 ms for the directory, 23 ms for the medical explorer and 18 ms for cutoffs. These are local smoke results.
- Chromium verified staff OTP, enquiry navigation and the historical publication workspace. Student registration and email verification enabled access to the college-guidance workspace. The homepage was checked at 390, 768 and 1440 CSS pixels. The authenticated student page was checked at 390 CSS pixels. No horizontal overflow was observed in those checks.
- Captured updated screenshots. A before screenshot, a full accessibility audit, a comparative performance benchmark, and the full cross-module enquiry-to-publication UAT were not completed. Publication of the supplied images and achievements remains pending.

See [Phase 9.1B verification](PHASE_9_1B_TEST_REPORT.md) for the later enquiry-to-withdrawal walkthrough and media checks.
