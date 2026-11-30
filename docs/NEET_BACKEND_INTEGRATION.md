# NEET backend integration
> Historical phase record. The automated predictor described here was retired in Phase 9.1. See [current scope](PREDICTOR_REMOVAL_REPORT.md).

Next.js forwards the NEET route groups to Express. Server-rendered NEET screens fetch the published catalogue and use explicit empty and API-unavailable states. The submitted rank is sent by POST and excluded from structured request logging. The UI builds historical reports from backend responses. Operational pages do not use Phase 2 demo fixtures.

Existing Better Auth portal rules and origin checks protect student and admin mutations. Anonymous prediction is in memory; account persistence is opt-in. Account deletion and owner-authorized deletion remove saved comparisons. Deployment needs the additive migration and a verified dataset. On a large production corpus, move full-snapshot reads and cutoff filtering to dedicated indexed paginated queries and benchmark with real coverage before launch.
