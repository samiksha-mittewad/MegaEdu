# Phase 3 NEET API
> Historical phase record. The automated predictor described here was retired in Phase 9.1. See [current scope](PREDICTOR_REMOVAL_REPORT.md).

All JSON responses use the existing `success/data` or `success/error` envelopes. The public group is `/api/v1/neet`.

- GET metadata and dataset-coverage expose active version and published dimensions. With no data they return `insufficient_data` and empty coverage.
- GET catalogue returns the paired published snapshot for the existing frontend. GET colleges and cutoffs support validated limit/offset and filters. GET colleges/:id reads one published college and its related records.
- POST compare accepts up to four college IDs. POST predict accepts year, rank, rankType, authority and course, plus optional category, quota, round, states, ownership, location and budgetPaise. Results contain observed closing ranks, provenance, dataset/model versions and no guarantee; forecasts are withheld.
- GET fees and seat-matrix explicitly return unavailable until verified sources are published.
- GET/POST student/history and DELETE student/history/:id are owner-scoped. Saving recomputes the comparison server-side and requires consent. GET/PUT student/shortlist reads or changes only the signed-in student's mapped SavedCollege records.
- GET /api/v1/admin/neet/datasets lists drafts; GET datasets/:version previews counts, sources and cutoff samples. POST datasets stages validated JSON. POST datasets/approve requires an independent super administrator and source-review confirmation. POST datasets/publish and datasets/rollback require a super administrator and an approved version.

Report files are generated on demand in the browser from the published response and carry the dataset version and source links. A server report endpoint and preference-list account persistence remain open.
