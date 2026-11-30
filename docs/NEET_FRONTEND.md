# NEET UG predictor frontend
> Historical phase record. The automated predictor described here was retired in Phase 9.1. See [current scope](PREDICTOR_REMOVAL_REPORT.md).

Phase 3 supersedes the demo and local-file activation below. The operational pages now consume the published PostgreSQL snapshot and fail closed. See [Phase 3 backend integration](NEET_BACKEND_INTEGRATION.md).

## Implementation plan

Reuse Phase 1.5 navigation, workspace authorization, form tokens, loading states and Motion. Add a single typed synthetic catalogue behind a mock service. Build the public flow first, share it with the student workspace and add a separate staff-only demo workspace. Verify forms, local planning tools, reports and role boundaries before handing off.

The Phase 1.5 audit in `UI_UX_AUDIT.md` is the repository's existing UI report. The original public directory remains the verified directory. The medical explorer presents synthetic seat options and never merges those fixtures into live college data.

## Routes and data

- Public tools are available at `/neet-college-predictor`, `/neet-college-predictor/results`, `/medical-colleges`, `/medical-colleges/[slug]`, `/neet-cutoffs`, `/compare-colleges`, `/shortlisted-colleges` and `/neet-choice-builder`.
- The authenticated student workspace reuses these tools under `/student/neet`, with session history at `/student/neet/history`. The backend's existing portal response gates each render. Academic marks percentage cannot prefill AIR or NEET marks.
- The admin workspace at `/admin/neet-predictor` uses the existing admin portal access check. Imports accept CSV and Excel .xlsx, first worksheet only, up to 1 MB, 500 data rows and 40 columns. Valid rows update a temporary snapshot. Restores and edits affect that tab only, and there is no publication endpoint.
- Exam year and quota choices are development configuration. The mock filters course, authority, explicitly chosen category, quota, round, ownership, geography and tuition. It never infers official eligibility or computes a chance or estimate from a student's rank. Rank and classification examples are fixed fixtures. Missing fees remain unknown, and estimated closing rank is labelled AIR only.
- AIR, eligibility answers and prediction history remain in memory. Refresh and full navigation clear the session. Local storage contains only known demo college IDs and preference order. An unavailable identifier is ignored. Planning is device-local.
- PDF and CSV downloads identify their records as synthetic. PDFs exclude reservation category, domicile, disability and minority/NRI indicators. AIR and state merit rank are shown in separate series or rows. The counselling CTA opens the existing enquiry form without sending prediction data.

## Future API integration

`PredictorService`, `StudentPredictorService` and `PredictionReportService` are frontend contracts. A future authenticated SavedCollege adapter should resolve official college IDs against the existing Prisma model and enforce owner scoping server-side. Student history and report endpoints need explicit ownership, retention and consent policies before storing exam inputs. No backend handlers or database models were added.

A future catalogue API should expose stable college and seat-option IDs, provenance, verification/publication state, dataset version and cursor pagination. The comparable cutoff key includes institution, course, authority, year, quota, allotted category, round and rank type. Fees are represented in paise. The current demo explorer filters an in-memory catalogue; production filters and exports must be scoped to a verified dataset version.

Student enquiries use the existing message and contact fields. A consent-led predictor context field would need an explicit API contract, a reviewed retention policy and a future persisted reference. This implementation does not attach context to enquiry payloads or WhatsApp links.

## Verification

Frontend ESLint, TypeScript, six Vitest tests and the Next.js production build passed. Chromium exercised the predictor wizard, direct results entry, responsive layout and mobile filters, college details, comparison, shortlist, keyboard choice ordering, CSV and PDF downloads, student session history, the admin login boundary, CSV duplicate review, Excel preview and validation, and local dataset restore. The exported files were inspected for the PDF warning and the synthetic CSV labels.

## Historical-data mode

The predictor can now use a reviewed 2022–2026 dataset in `apps/frontend/src/features/neet/official-data.json`. The checked-in file has no published records yet, so the existing clearly labelled demonstration remains available.

For each official MCC or Maharashtra CET Cell publication, record the final publication URL and cycle, then extract aggregate opening and closing ranks by institution, course, authority, quota, allotted category, round and rank type. Preserve separate ranks for AIR and state merit. Resolve institution IDs consistently across years and retain separate options when cohorts differ. Use finalized postings and distinguish each file's cycle coverage. Preserve unavailable tuition, intake and other optional facts as null unless separately sourced. Candidate names, application numbers and other personal records should never enter the bundled data.

The input is validated in `historical.ts`. It requires unique stable IDs, valid college and option references, 2022–2026 years, approved HTTPS source hosts and one cutoff per cohort, rank type and year. This validation checks structure and provenance fields. Verify each aggregate against the cited publication before committing any data. A verified dataset activates historical mode and the UI displays its covered years and source links.

Historical comparisons use only verified AIR from the exact option in cycles earlier than the selected year. The reference closing AIR is the median of those observations. At least two comparable years are required for classification. Likely means AIR reached every observed closing rank, Possible means it reached some, and Ambitious means it reached none. These are descriptive observations. State merit records remain available in the cutoff explorer and never drive an AIR classification. Select 2027 to include verified 2026 cutoffs in its historical comparison.
