> Migration-20 local continuation: tenant administrators can manage a display contact and opt out of in-app issue-status or assignment notifications. The owner-reviewed official email remains unchanged, active members can read their selected tenant contact, and submission/security notifications remain unconditional. Three fresh local migration variants and the current browser groups passed; hosted state and the remaining release requirements are not verified. See [the checkpoint](COMBINED_PHASE3_PHASE4_CHECKPOINT.md).

# Tenant security model

**Local draft only.** The [execution checkpoint](COMBINED_PHASE3_PHASE4_CHECKPOINT.md) records validation and remaining release blockers. Public multi-organisation activation remains prohibited.

An organisation selector is not authority. Server routes resolve it against an active verified identity, active membership and active organisation. RLS policies and membership-checked functions separately authorise tenant operations. Student access is limited to their own complaints and notifications; organisation administrators manage their own tenant. Issue identity, ownership and tenant-consistent child relationships are guarded in the database. Existing global profile roles are retained for compatibility but do not authorise converted tenant operations. A suspended organisation or membership loses tenant access.

Global Auth profiles are shared identities. Legacy global student ID and department columns are not directly selectable by authenticated users; tenant-specific values are obtained from membership-backed functions. Platform ownership is separately verified and does not itself confer access to tenant complaint data. A reviewed production bootstrap procedure is still needed.

First and additional administrator invitations are email-bound, expiring, single-use and stored as hashes. Acceptance requires a verified matching identity and checks the inviter's eligibility; revocation and rotation invalidate pending tokens. Legacy global invitation grants are revoked. Local tests exercise replay, expiry, suspended inviters and concurrent acceptance, but do not establish production email deliverability or applicant ownership.

The `issue-attachments` bucket is private. New paths contain organisation and issue IDs, and RLS checks tenant membership and issue ownership. Legacy attachment paths retain restricted read compatibility during migration. The draft copy tool verifies ownership, hashes and compare-and-swap reference state, and retains originals; a complete object inventory, broader race testing and production rehearsal remain necessary.

Gemini requests are server-side and advisory. The tenant AI setting gates processing; category and duplicate inputs and privileged metadata updates are scoped to the issue organisation. Invalid results and errors fall back, and requests have a timeout. Do not treat frontend filtering or service-role access as a security boundary; service-role operations bypass RLS and require explicit tenant predicates and continued review.

Authenticated local tests cover a range of cross-tenant denials, lifecycle operations, membership management, suspension, invitation acceptance and storage paths. They do not yet cover every API, function, race, attachment migration case or AI payload. Never infer hosted state or release readiness from local results.
