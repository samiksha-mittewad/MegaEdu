# Student portal API

New endpoints use the same-origin Next.js proxy under `/api/v1/student/portal`. All require a verified student session. Writes also check the configured frontend origin. JSON responses below are opt-in additions. Existing records, CRM and NEET responses keep their contracts.

| Method and path | Request and response |
| --- | --- |
| GET /profile | Verified account name and email, owner profile, draft and completion timestamp. |
| PUT /profile | Names, location, exam name, nullable marks percentage, strictly validated draft, completion flag and explicit consent when completing. Returns 204. |
| POST /invitation | Accepts an opaque code with a verified student session. Returns 204 after linking the eligible enquiry. |
| GET /journey | Owner-scoped applications, meetings, document status, active counsellor projection, reminders, shortlist count and response timestamp. |
| GET /applications/:id | Owner-scoped application status, college, course, cycle, update and confirmation dates. |
| GET /colleges | Optional `q`, `city`, `state`, `type`, `sort`, `suggested` and `page`. Returns 12 verified colleges per page and total. |
| GET /colleges/:id | Verified directory record. |
| GET /shortlist | Saved verified colleges with personal labels and notes. |
| PUT, DELETE /shortlist/:collegeId | Upsert or remove a college. Optional label or notes on PUT. Returns 204. |
| GET, POST /choices | List or create private named choice lists. POST accepts `name` and ordered `choices` with `collegeId`, `course`, and `notes`. |
| PUT, DELETE /choices/:id | Replace metadata and order transactionally, or delete. Returns 204. |
| GET /slots | Available published times in the next 30 days for the active assigned counsellor. |
| POST /appointments | Accepts `slotId` and optional owned upcoming meeting ID `replaces`. Returns the newly booked meeting ID. |
| POST /appointments/:id/cancel | Cancels an owned future CRM appointment. |
| POST /reminders | Accepts `title` and offset-bearing ISO `startsAt`. Returns reminder ID. |
| DELETE /reminders/:id | Deletes an owned reminder. |
| GET /notifications, /notifications/unread | Lists up to 100 recent events and provides the total unread count. |
| PATCH /notifications/:id, POST /notifications/read-all | Marks the selected event or all owned events read. |
| POST /guidance | Requires explicit callback consent, phone and message. Returns a CRM reference. Active requests return the existing reference. |

A missing or inaccessible individual resource returns 404 where the result would otherwise reveal ownership. Request validation returns 422 and concurrency conflicts return 409. Protected responses use `Cache-Control: private, no-store`. Private file transport remains `POST /api/v1/records/student/documents` and `GET /api/v1/records/student/documents/:id`.

Admins publish and withdraw unbooked slots using GET and POST `/api/v1/admin/crm/portal-slots` and DELETE `/api/v1/admin/crm/portal-slots/:id`. These use the existing CRM response conventions.

Administrators may send an invitation through POST `/api/v1/admin/crm/leads/:id/invite`. The response never includes the code.

## Student services

Student paths below are relative to `/api/v1/student/portal/services`.

| Method and path | Contract |
| --- | --- |
| GET /requirements | Active requests, due dates, and latest file metadata owned by the student. |
| PUT /choices/:id/share | Body `{ share: boolean }`. Shares with the exact active assignment or removes access. Returns 204. |
| GET /resources | Only approved resources, searched by title, category and summary using `q`; optional `page` with 20 results per page. |
| GET /deadlines | Upcoming published official dates with named authorities and HTTPS references. |

`POST /api/v1/records/student/requirements/:id/upload` and `POST /api/v1/records/student/documents/:id/replace` accept a raw PDF and the existing `X-File-Name` header. Both return 201, 404 for an unavailable owner-scoped target, or 409 if the request changed or a replacement is ineligible.

Administrators use `/api/v1/admin/crm/student-services` with GET and POST on `/requirements`, `/resources` and `/deadlines`. DELETE on `/requirements/:id` or `/deadlines/:id` withdraws the item; PATCH on `/resources/:id` sets its `approved` flag. Publication of a deadline requires an explicit `verifiedSource: true`. Counsellors use GET `/api/v1/counsellor/crm/student-services/choices` to read lists explicitly shared with their active assignment.
