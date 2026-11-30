# Phase 3 test report
> Historical phase record. The automated predictor described here was retired in Phase 9.1. See [current scope](PREDICTOR_REMOVAL_REPORT.md).

- Python: three tests passed for source validation, rank aggregation and chronological model evaluation.
- Backend: ten tests passed across existing auth/record workflows and NEET validation, isolated staging, independent review, publication, rollback and history ownership. Lint, TypeScript and build passed.
- Frontend: eight tests, targeted ESLint, TypeScript and Next.js production build passed. Chromium exercised the public predictor from 320 to 1440 px, no-data submission and anonymous admin redirection. There were no real published records available for a production-data UI test.
- PostgreSQL: all seven SQL migrations applied in a disposable PostgreSQL 17 database. The Phase 3 integration test used an isolated fixture and cleaned up its fixture versions. Existing development volumes were left in place. Prisma's official JavaScript PostgreSQL driver adapter was used for this local check. Prisma migration CLI bookkeeping was outside this check.
- Performance: three loopback requests against the empty dataset coverage endpoint returned HTTP 200 in 2.4–3.0 ms. This is an empty-data smoke measurement. Production dataset latency and capacity remain unmeasured.
- Official publication: zero verified dataset rows. No model evaluation score is available.
