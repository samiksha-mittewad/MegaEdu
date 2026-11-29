# Messaging architecture

EngagementMessage is keyed by the exact CounsellorAssignment. The database transaction checks current assignment before a write, prevents duplicate submissions with a client request key, and suppresses repeated unread plain-message notices. Messages use server timestamps and bounded pages. The open message view polls every 25 seconds while visible. There is no admin read endpoint for assignment conversations. Assignment termination revokes both parties’ access to that thread. Staff can attach approved resource references. Binary uploads remain unavailable.
