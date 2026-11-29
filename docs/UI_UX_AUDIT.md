# Phase 1.5 UI audit

The existing app uses Inter and Plus Jakarta Sans, a navy/blue/warm-white palette, and a consistent M lettermark. Its strongest foundations are separate portal roles, working server-side reads, and forms connected to existing endpoints. The homepage has a clear content order. The floating decorative cards, repeated surfaces and overlapping public, student and admin styles create visual inconsistency. Authentication headings and mobile navigation need clearer semantics. The college directory needs a local search of verified entries, and the enquiry form needs field-level feedback and the existing optional message field. Academic editing, file upload, staff content publishing and workspace loading benefit from clearer state and recovery.

## Implementation checklist

- Consolidate public and portal tokens, refine the homepage composition and keep its existing sections.
- Give public and private navigation keyboard and mobile affordances. Respect reduced motion and keep server-rendered content visible.
- Use verified API data for colleges, metrics and stories. Use a practical admissions guide for the hero in the absence of approved campus imagery.
- Preserve all existing auth, file, enquiry and publication endpoints. Improve feedback, editing and supported filters.
- Verify the build, browser widths, interactions and available portal workflows.

## Delivered refinements

- Shared colour, typography, spacing, control, motion and workspace styles retain the existing lettermark and two font families. Next.js optimizes local copies of the existing variable fonts.
- The homepage keeps the pathways, services, verified results, introduction, colleges, testimonials, counselling journey, community, FAQs and contact. Verified college entries can be filtered locally by name, location and type. The enquiry form sends the existing message field and waits for a backend reference before confirming success.
- The student workspace groups account information, academic editing and private uploads. Upload progress reports transport progress, and completion requires an HTTP 201. The gallery shows published results only. Its local test fixtures remain available to tests.
- Admin panels retain existing metrics, filters, CSV export, student records and private documents. The content editor groups the fields accepted by the API and adds draft feedback and publication confirmation. The counsellor directory filters only the assignments already returned by the authenticated endpoint.
- Navigation uses native modal dialogs on mobile. The public page can stream its verified-data sections with loading feedback. Motion respects the browser preference and the server renders the content at full visibility.

## Content and API boundaries

The hero uses an admissions guide because no approved campus photos were supplied. Use client-approved photography and legal URLs when supplied. College courses, fees and images are outside the existing listing payload. The content publishing API accepts contact values, social links and testimonials, so no image-management workflow is exposed.

## Verification

Frontend ESLint, TypeScript, the existing Vitest test and the production Next.js build passed. Chromium exercised the homepage, all seven auth screens and five signed-in screens at widths from 320 through 1920 pixels, including all eleven widths in the brief. No horizontal page overflow was observed. Browser checks also covered keyboard dismissal and focus return for the mobile menu, reduced motion, enquiry validation and submission, academic profile saving, private PDF upload/download, checklist persistence in the current session, the published-only results view, admin draft review and cancellation, and counsellor assignment filtering. Live tests used temporary accounts and an isolated local API, database and Mailpit.
