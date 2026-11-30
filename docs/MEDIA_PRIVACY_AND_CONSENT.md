# Media privacy and consent

The existing results API exposes only published, verified, consent-linked success stories. The existing static media path does not enforce record-level withdrawal after a URL is known. Leave new identifiable media outside the public tree until an access-controlled derivative and withdrawal workflow is ready.

That workflow should keep originals, consent evidence and drafts in private storage. A reviewed derivative must be decoded and re-encoded, stripped of metadata and served only while its approved publication state is current. Quarantine uploads, validate signatures and decoded size, use generated filenames, and audit approval and withdrawal. Confirm purge or expiry of cached derivatives and review the workflow with the client before publishing.

Phase 9.1B implements private managed originals and revocable public derivatives for new uploads. See the [current media workflow](PHASE_9_1B_MEDIA_AND_HANDOVER.md). The static-file limitations above apply to legacy records.
