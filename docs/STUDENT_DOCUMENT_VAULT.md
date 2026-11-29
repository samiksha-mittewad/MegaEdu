# Student document vault

Uploads accept a PDF up to 8 MB through the existing authenticated route. The backend checks the PDF header and filename, writes a generated object key to private filesystem storage and records metadata. Downloads reauthorize ownership and send an attachment. Staff review uses the existing CRM.

Administrators issue and withdraw student-specific requests in **Documents** in the CRM. Each request contains a title, instructions and an optional due date. The student receives an in-app notification and can upload to the request from the vault.

When staff mark an upload rejected or request a replacement, the student can upload a new PDF linked to the original and the same checklist item. Only the latest file can be reviewed or replaced. Prior versions and their private downloads remain available to the owner and authorized staff. Withdrawing a request stops new checklist uploads and keeps existing documents. Internal review notes stay private.

Student-visible review messages, malware scanning and private object storage remain open.
