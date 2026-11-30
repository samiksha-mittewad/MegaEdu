# Phase 9.1B verification

## Build and regression checks

- Backend and frontend type checks, ESLint and production builds passed. The frozen lockfile was validated offline using pnpm 10.28.0. Sharp 0.35.5 is now an explicit backend dependency, reusing the package version already locked for Next.js.
- PostgreSQL and Mailpit regression run passed 47 backend tests. Frontend Vitest passed three tests, and two Python historical-source pipeline tests passed. The media regression was then extended to cover editorial-page image association and re-run successfully.
- The media suite checks anonymous and counsellor denial for private previews, spoofed image rejection, generated WebP and EXIF removal, owner-only approval, the guardian requirement, privacy of evidence, initial publication refusal, visibility, old URL revocation, removal from an associated public page, renewed consent checks and idempotent draft import.

## Production browser and HTTP walkthrough

Chromium and HTTP requests ran against a production build with isolated PostgreSQL, Mailpit, private fixture directories and fictional records. The run exercised:

1. Public admission services and enquiry submission. An owner assigned the record, and the counsellor saw it in the assigned queue and scheduled a follow-up.
2. The student verified an account through Mailpit before CRM conversion, as required by the existing workflow. The counsellor recorded admission preferences and a manual recommendation. Staff requested a document, the student uploaded a test PDF, and staff verified it.
3. Staff created an application and appointment, assigned a counselling package, verified a test payment and retrieved the student receipt. Staff advanced the application through submitted, offered and confirmed states using synthetic evidence. The student saw the confirmed state in the portal.
4. An owner signed in with staff OTP. Business contact details remained private until publication and were then unpublished.
5. An owner uploaded a generated image through the Website Content browser form. The test created a private achievement, confirmed that early publication failed, approved and published the image and story, and saw the story publicly. After consent withdrawal, the public response and page excluded the achievement and the previous direct image URL returned 404. The audit entry and the operational lead remained.
6. The CMS was checked at 390, 768 and 1440 CSS pixels for horizontal page overflow. Screenshots used fictional data. Full keyboard, assistive-technology and comparative interaction-count studies remain open.

The local warmed median across five sequential requests per URL was 14 ms for services, 17 ms for success stories and 3 ms for the results API. These fixture-based observations do not establish production capacity or a performance improvement. No like-for-like pre-change CMS screenshots or load benchmark were captured.
