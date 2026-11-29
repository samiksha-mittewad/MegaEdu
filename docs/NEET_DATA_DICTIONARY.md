# NEET data dictionary

- A college has a stable ID, verified display name, city, state and ownership.
- A seat option identifies college, authority, course, quota, allotted category and round. Candidate category remains distinct.
- A cutoff observation identifies one option, admission year and rank type. Opening rank is the lowest allotted rank in the normalized rows; closing rank is the highest. Allotment is distinct from confirmed admission.
- Source URL and SHA-256 refer to the actual official artifact. File upload year never determines admission cycle.
- Nullable fee, intake and forecast fields mean unavailable. An absent record is not zero and does not establish ineligibility.
