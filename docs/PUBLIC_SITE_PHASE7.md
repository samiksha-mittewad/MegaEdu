# Phase 7 public site and CMS

## Starting audit

| Area | Existing implementation |
| --- | --- |
| Homepage and navigation | Working Phase 1.5 responsive site, navigation drawer, pathways, FAQs and enquiry form. |
| CMS | Single JSON record for site settings, social links and testimonials. No per-page workflow. |
| College data | Verified canonical College records; separate NEET dataset explorer and publication gates. |
| Courses | CRM course catalogue exists. Public course descriptions and catalogue-to-college links are missing. |
| Outcomes | Verification, consent and publication checks already govern public results. |
| Appointments | Authenticated assigned-student booking and public callback intake work. |
| SEO | Global metadata with a placeholder host. No sitemap or robots route. |
| Media and analytics | Existing approved assets and private student PDF storage. No approved public asset library or acquisition analytics. |

The attachment ends during college detail requirements. Implementation follows the visible brief and uses the existing Express API, Next.js application, WebsiteContent and CRM lead workflow.

## Editorial operations

Use **Administration → Website content** at `/admin/content`. Create a draft, review the private preview, save, and confirm editorial approval to publish the last saved draft. Editing a published entry updates only its draft. Withdrawal removes its public copy and sitemap entry. The old dashboard site settings still manage contact links, social profiles and testimonials.

- **Homepage** edits the hero title, supporting copy, approved photography and optional introduction. Published services and admission guides appear on the existing homepage.
- **About, FAQ and legal pages** use fixed slugs. Only approved legal pages appear in the homepage footer.
- **Team** entries use approved display names, designations, bios and photographs in CMS records. Internal staff accounts and contact details stay separate. The team index is hidden until a first entry is published.
- **Services, guides, articles and updates** use reusable directory and detail views. Copy is plain text with paragraphs and approved HTTPS source links.
- **Courses** use the active CRM course reference and an approved source. Editors can add qualification, stream, duration, entrance exam, route and related verified college slugs.
- **Colleges** retain their canonical directory records. Publish a college editorial record with the matching verified slug and source to add affiliation, recognition, exam, admission route or verified annual tuition. Tuition is stored in integer paise. Unknown values display as unavailable and are excluded from fee filters.
- **Success stories, achievements and gallery** reuse existing verification and consent gates. Testimonials use existing approved site settings. The CMS does not seed any new source, result, rating, fee, testimonial or staff profile.

Approved images are managed as deployed assets under `apps/frontend/public/public-media/`. Use a permitted raster file and meaningful alternative text. Only local `/public-media/` paths are accepted in the editor. The current editor has no asset upload workflow.

## Discovery, intake and SEO

Public visitors can browse, filter and compare two to four verified colleges from the same results page without an account. Saving uses the existing private student shortlist. The medical-college tools still follow the Phase 3 data publication rules. Phase 3.1 remains deferred.

The homepage, contact and appointment request forms write to the shared Lead queue. Current forms record explicit callback consent, the entry point and an idempotency key. They validate origin and inputs, include a honeypot, and apply a per-email limit over a 15-minute window. The legacy endpoint shape remains compatible. The editor reports 30-day aggregated lead entry points with no contact details. A public appointment request creates a callback enquiry. Confirmed bookings still use the assigned-student calendar workflow.

Set `SITE_URL` to the approved canonical origin in the frontend environment. This enables canonical URLs, Open Graph URLs and the XML sitemap. Without it the robots route disallows crawling and the sitemap is empty. Parameterized directory views and comparison pages are marked noindex. Private and account routes return an X-Robots-Tag in addition to their existing access controls.

## Contracts and deployment

| Route | Contract |
| --- | --- |
| GET `/api/v1/public/content/:kind` | Live entries, SQL filters and 12-item pages |
| GET `/api/v1/public/content/:kind/:slug` | One published page and its verified college links |
| GET `/api/v1/public/colleges` and `/colleges/:slug` | Canonical verified directory, optional sourced facts and filters |
| GET `/api/v1/public/sitemap` | Published paths and verified college slugs |
| GET `/api/v1/admin/content`, `/courses`, `/enquiries` | Protected editor rows, course options and attributed lead aggregates |
| PUT `/api/v1/admin/content/draft` | Validate and save a draft snapshot |
| POST `/api/v1/admin/content/:kind/:slug/publish` or `/withdraw` | Audit a publication change. Publish requires `approved: true`. |
| POST `/api/v1/enquiries` | Existing intake plus optional `website` with entryPoint, consent and request ID |

Apply additive migration `20261129050000_website_enquiries` using the documented Prisma deployment process before serving requests. It adds Lead consent and attribution columns, a request uniqueness constraint and an enquiry lookup index. Content drafts and live snapshots use the existing WebsiteContent table. Production copy, brand photography, legal policies and verified facts require client approval.

Editorial scheduling, role-separated approval, rich block editing and managed media uploads remain open. Enquiry reporting measures submissions by entry point. Session analytics and cross-device attribution remain outside this implementation.

## Verification

- Frontend and backend lint, TypeScript and production builds passed. All 29 backend tests and eight frontend tests passed.
- Integration coverage includes administrator authorization, private drafts, live snapshots, withdrawal, canonical course linkage, published fee filters, sitemap records and enquiry consent, attribution and idempotency.
- Production Chromium verified staff OTP, editorial draft and publication, anonymous service detail, canonical metadata and sitemap, college comparison, and a real enquiry reaching CRM. Checked the public layout at 320, 390, 768, 1024 and 1440 CSS pixels. Captured the original homepage and the updated editor and service detail.
- All 12 SQL migrations applied to an isolated PostgreSQL database with `psql`. Native Prisma deployment verification remains blocked by HTTP 403 from the engine host. Tests used the temporary Prisma JavaScript client with the PostgreSQL adapter described in the Phase 5 report.
