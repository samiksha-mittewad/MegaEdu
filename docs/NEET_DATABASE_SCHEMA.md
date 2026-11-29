# NEET database schema

The additive migration `20261129000000_neet_publication` adds immutable staged dataset content, normalized cutoff rows, a single active publication pointer, and student-owned history snapshots. Existing migrations and business tables remain intact. The active pointer changes transactionally with its audit event. The cutoff key uses dataset version, exact seat option, year and rank type. Positive ranks, ordering, supported years and checksum shape are constrained in PostgreSQL.

Student selections reuse `StudentProfile` and `SavedCollege`. A published college ID must match an independently mapped existing `College.slug` before account synchronization. Draft staging never changes the public college directory. Fee, seat-matrix and policy storage require separately validated official records.
