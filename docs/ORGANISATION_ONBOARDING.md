# Organisation onboarding

**Local draft only. Do not activate public onboarding or deploy until the remaining release checks in [the execution checkpoint](COMBINED_PHASE3_PHASE4_CHECKPOINT.md) are complete.** No hosted configuration or real email delivery has been verified.

## Organisation applicant

1. Submit the proposed organisation and first administrator details at `/register-organisation`.
2. Wait for platform-owner review. Submitting an application does not grant membership or access.
3. The owner must independently verify the applicant's authority before approving. Approval issues an invitation to the specified first administrator; the invitation is bound to the verified email identity, expires, and can be used once.

## Platform owner

Sign in at `/platform/login`, review applications at `/platform/dashboard`, and confirm independent verification before approving. The dashboard supports suspension and restoration. An organisation can be activated only when the required settings and an eligible administrator exist. Platform ownership is separate from organisation membership and does not itself grant complaint access. The only currently supplied bootstrap script intentionally targets a disposable local Supabase project. A production owner bootstrap procedure remains an open release prerequisite; do not point the local script at hosted services.

## Organisation administrators

Open the invitation link, sign in or register with its invited email address, verify that identity, and accept. Existing Auth accounts are reused. After selecting the organisation, configure categories, locations, settings and the student membership policy. The organisation members screen lists requests and permits authorised membership management; active administrators can invite additional administrators. Invitation revoke, resend and expiry are enforced by the tenant invitation functions. The former global-role invitation functions are disabled.

## Students

Register or sign in, verify the email address, then use `/join` with the organisation code. If that organisation enables approval-based requests, the request remains pending until an administrator approves it. The default registration policy is restricted. Rejected requests currently become suspended. Select an active eligible organisation before submitting or viewing its complaints; switching reloads the current context.

## Delivery and validation limits

Tenant invitation delivery requires server-side email provider configuration and a canonical application URL, as described in [deployment guidance](DEPLOYMENT.md). Invitation tokens are single-use and email-bound; avoid recording message bodies or tokens in logs. Local tests use a loopback email sink and do not prove hosted deliverability, domain ownership, abuse resistance, or the real-world authority of an applicant. Production SMTP configuration, identity recovery, full security acceptance and live operational approval remain release prerequisites.
