# Student CRM integration

Applications, appointments, documents and counsellor assignments come from the original Phase 4 records. Confirmed admissions reuse the application state. Staff actions and slot bookings become visible on a subsequent fetch. There is no live socket connection.

PostgreSQL triggers record portal-safe events for application creation and status changes, document status changes, active assignments and appointment updates. Notifications persist read state and carry event classes only. Student notes, staff notes and names stay out of notification payloads.

The existing authorized CRM conversion links a lead to a registered, verified mailbox and uses the existing profile keyed by user. An account cannot claim a profile based on a submitted name or phone. Administrators can also email a 24-hour invitation for a qualified or counselling enquiry. The signed-in student enters the opaque code from that mailbox, and acceptance requires a verified email match and a still-eligible lead. Only a code digest is stored. Acceptance is transactional and replay returns success only for the already-linked owner. Standalone offline profiles and merging two existing student accounts remain outside this workflow. Existing converted leads retain their student links. A student callback goes into the existing leads queue only after explicit consent.

Student choice lists are private by default. Sharing targets the exact active counsellor assignment, includes personal notes and future edits, and ends on withdrawal or reassignment. A subsequent counsellor needs separate authorization from the student. The counsellor CRM exposes only shared lists through **Shared choice lists**.
