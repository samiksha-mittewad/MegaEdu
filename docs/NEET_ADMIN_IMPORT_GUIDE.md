# Admin import and publication

Open `/admin/historical-cutoffs` with an authorized staff account. Stage a normalized aggregate JSON file up to 30 MB. The separate 32 MiB staging parser runs after admin authorization. Do not upload candidate records. Repeated identical content returns the existing staged version. Changed content under an existing version is rejected.

Open Review manifest to inspect cohort counts, the source registry and a sample of cutoffs. Reconcile the full local normalized file against the official source before approval. A separate super administrator confirms review and can activate an approved version. Restore switches the active pointer to an approved snapshot. Approval, publication and rollback are audited. The workspace accepts reviewed JSON; raw CSV/Excel/PDF conversion occurs privately in the ingestion workflow.
