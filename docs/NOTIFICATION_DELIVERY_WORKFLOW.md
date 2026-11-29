# Notification delivery

The existing API worker checks official deadlines and Phase 9 announcements and event reminders each minute. PostgreSQL checks the active audience and writes each publication reminder once per student. Failures retry at the next tick. The worker writes in-app notifications only. It has no email, WhatsApp, third-party delivery receipts or campaign queue. Withdrawing a publication, losing eligibility, or cancelling an event registration withdraws access to its notice.
