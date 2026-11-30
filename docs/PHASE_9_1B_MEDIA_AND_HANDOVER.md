# Phase 9.1B media, consent and website content

## Operator workflow

Open **Website Content**. Website pages manages leadership, admission services, FAQs and updates. Business and contact stores a private draft that an owner can review, publish or unpublish. Photos and achievements provides private image uploads, editing, previews, review and publication. Replace a photo by uploading and approving a new derivative, updating the content association and withdrawing or archiving the previous photo where appropriate.

Staff may draft and submit content. The existing super-administrator role handles sensitive approval, publication, unpublishing, consent withdrawal and archival. The approving owner attests to website-use rights, records the consent date and private evidence reference and confirms verification. Minors and people of unconfirmed age require recorded guardian consent. Consent is stored separately from editorial verification and approval. Incomplete student stories remain private. Course, year and description are optional.

Ten poster transcriptions remain in the existing restricted workspace file. They were neither duplicated nor copied to a test or production database. An authorized operator can import the protected TSV into an approved environment with:

```sh
pnpm --filter @megas/backend exec tsx src/import-achievement-drafts.ts /absolute/private/path/achievement-drafts.tsv
```

The command creates private CMS drafts and skips repeat imports for the same normalized name and institution. Use the header followed by tab-separated display name, institution and optional course. No real records or imagery were published in this phase.

## Storage and security

- Reuses the existing PostgreSQL WebsiteContent and AuditLog tables. There is no schema migration. Legacy SuccessStory rows are still readable through their existing verified publication mechanism.
- Set `WEBSITE_MEDIA_DIR` to a private, persistent directory outside any web root. The default is `.private-media` under the API working directory. Back up the database and media directory together. For multiple API instances, share the private storage.
- JPEG, PNG and WebP are accepted up to 8 MiB. The API validates signatures and decoded format, rejects multi-frame images, caps decoding at 16 million pixels, limits concurrent decodes per process, and writes a resized, re-encoded WebP with metadata stripped. Original bytes are quarantined in the private directory and have no download route. Re-encoding and isolation reduce exposure. Independent malware scanning and production storage and proxy limits remain operational checks.
- Staff previews use the authenticated same-origin endpoint. Originals are never served. Public derivatives use an opaque UUID token renewed at publication. Public URLs and result responses use no-store. Next's image optimizer is bypassed for revocable derivatives.
- Withdrawal removes the story from results, revokes the linked image and retains a private audit entry. Other content referencing a withdrawn managed image loses its image on the next read. Standalone photo withdrawal removes the photo while separately consented story text can remain. Renewed, later-dated consent and a new review are required to republish. An archived record stays archived.
- Public access checks run on every derivative request. Configure any production CDN to honor no-store and purge prior caches at rollout. Previously downloaded copies and already-open pages remain outside server control. Legacy static images require operator review and migration before direct URLs can be revoked.

## Routes

- `GET/PUT /api/v1/admin/content/business` loads/saves business drafts. `POST /api/v1/admin/content/business/:action` publishes or unpublishes as owner.
- `GET /api/v1/admin/content/library` lists private CMS records. `GET /api/v1/admin/content/library/published` supplies the approved media picker.
- `POST /api/v1/admin/content/library/media/upload` accepts raw image bytes with caption and category query fields. `GET /api/v1/admin/content/library/media/:id/preview` serves the staff-only derivative.
- `POST /api/v1/admin/content/library/achievement` creates an incomplete or complete private draft. `POST /api/v1/admin/content/library/:kind/:id/:action` handles editing and lifecycle transitions.
- `GET /api/v1/public/media/:id/:token.webp` serves a currently approved derivative. `GET /api/v1/results` returns public achievements with an optional revocable photo URL.

## Client and operational review

Confirm legal identity, opening hours, communications channels, qualifications and current service details before publishing. Use the original company logo only after approval. Do not associate portraits through facial similarity. Keep the supplied photos, original brochures, consent evidence and names out of Git. Discuss whether to retire community groups and duplicate-looking workflows after reviewing actual usage and retention needs. The existing application already separates CRM lead follow-ups from student case tasks, and preserves assignment-scoped access, commerce and reports.
