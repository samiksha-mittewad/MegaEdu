# Architecture

The implemented request path is browser → Next.js → Express → Prisma → PostgreSQL. Next.js rewrites selected same-origin browser calls and uses Server Components to fetch public and authenticated views. Better Auth persists sessions and verification state in PostgreSQL and sends mail through SMTP. PostgreSQL, Mailpit and MinIO are declared in Compose. The current document implementation uses the Express server's private filesystem, with object storage planned in the development roadmap. Nginx or an equivalent HTTPS reverse proxy is a production deployment requirement.

The backend owns authentication, authorization and assignment scope. The frontend never connects to PostgreSQL. Server Components render portal and public reads; client components handle interactive views and writes. User and session state are separate from student and counsellor profile records.

| Boundary | Current scope |
| --- | --- |
| Identity | Student and staff Better Auth instances, verified email, account recovery and staff MFA. |
| CRM | Website enquiries, recent admin summary and lookup; follow-up and conversion flows pending. |
| Counselling | Active assignment scoping and dashboard summary; meetings, plans and payments are schema foundations. |
| Admission | Verified college directory, academic profile, filesystem PDFs and published outcomes; admission workflows pending. |
| Community and communication | Public community preview and SMTP authentication mail. Persistent community and messaging flows pending. |
| CMS | Limited publish operation for public contact, social and testimonial settings, with an audit entry. |

Timestamps use UTC semantics at the API boundary. Admin record dates are formatted for Asia/Kolkata. Schema monetary amounts use integer paise.

Phase 9.1 retains the historical cutoff publication and catalogue pipeline for factual college guidance. The automated prediction engine, client session state and runtime history routes are retired. Legacy saved prediction storage remains inactive pending a retention decision.
