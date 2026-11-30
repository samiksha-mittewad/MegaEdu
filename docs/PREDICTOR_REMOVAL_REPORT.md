# Automated predictor retirement

Phase 9.1 retires the public prediction form and results, the student prediction history, automated classification, rank-input APIs, prediction PDF generation, demo data and evaluation tools. Retired web URLs and API methods are no longer registered. Navigation and sitemap now lead to counselling and college records.

The public directory, verified medical college and historical allotment pages, shortlist, manual choices and counsellor recommendations remain. Staff use `/admin/historical-cutoffs` to publish verified source records through the existing independent review. The NEET API namespace remains for the factual catalogue, historical cutoffs, factual comparison and canonical shortlist integration.

The Prisma schema and applied migrations are unchanged. `NeetSavedPrediction` is inactive, and its data remains in place pending a client-approved retention review. Before any future cleanup, document counts in a restricted operational record, take a backup, verify restoration and apply an approved forward migration. The shared publication and cutoff data have ongoing use and remain in place.
