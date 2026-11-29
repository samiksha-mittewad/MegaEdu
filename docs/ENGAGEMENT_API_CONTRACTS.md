# Engagement API contracts

Authenticated prefixes are `/api/v1/student/engagement`, `/api/v1/counsellor/engagement`, and `/api/v1/admin/engagement`. Existing Better Auth, staff OTP, role and same-origin write checks apply. Mutations validate payloads using Zod. Restricted resource lookups generally return 404 across ownership boundaries.

| Area | Paths below the applicable prefix |
| --- | --- |
| Communities | `/communities`, `/communities/:id/membership`, `/communities/:id/members`, `/communities/:id/posts`, `/posts/mine`, `/posts/:id/comments`, `/comments/:id`, `/posts/:id/report`, `/posts/:id/:action` |
| Moderation | `/moderation`, `/moderation/:kind/:id`, `/questions`, `/posts/:id/answer` |
| Communication | `/conversations`, `/conversations/:id`, `/conversations/:id/read`, `/questions/:id/resolve`, counsellor `/resources` |
| Publications and events | `/publications`, admin `/publications/audience`, admin withdrawal `/publications/:id`, student `/events/:id/registration`, `/events/:id/join` |
| Resources and preferences | student `/bookmarks`, `/bookmarks/:id`, `/preferences`, admin `/resources/:id/access` |
| Support | `/support`, `/support/:id`, `/support/:id/replies` |
| Admin overview | `/metrics` |

Anonymous reads use GET `/api/v1/public/communities`, `/api/v1/public/education-resources` and `/api/v1/public/education-resources/:id`. Resource search accepts `q` and `page`. Protected histories use bounded pages. Private messages and post submissions take UUID request keys.
