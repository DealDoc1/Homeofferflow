# Bind package sending to the reviewed request — December 4, 2026

## Outcome

Original launch 2 advances after 7e8a0284ea8891427cc61d920a0d57ae51d8a821.
Custom-package sending now requires the opaque confirmation returned by the
server's document/signer preview. The server rebuilds the current request and
compares its stable identity before the delivery coordinator is called.
Changed terms, recipients, selected documents, sources, profile or IABS inputs
cannot silently replace the reviewed content. Missing/malformed confirmation
is refused before rendering or delivery. Owner identity is part of the binding.

This is a local feature checkpoint, not a deployment or completed signing test.
Existing standalone/offer API contracts remain unchanged. This unreleased
custom-package API now returns preview.packageFingerprint and accepts
confirmedPackageFingerprint on send; dashboard and offline fixtures are updated
together. Future clients must retain that confirmation only for the reviewed
selection. The shared stable context is used for both preview and delivery;
row versions, timestamps and delivery journals do not invalidate safe retries.

## User experience

Selection changes clear the confirmation. An incomplete preview cannot enable
Send. A 409 response hides Send, clears the old review and offers Review signer
details while preserving checked forms. Keyboard recovery targets that visible
control rather than a hidden Send button. No automatic send follows review.
A new explicit click is required. Other uncertain-delivery handling continues
to use the existing tracked request and status recovery.

## Verification

- 207 focused Python tests pass with actual buyer source/IABS pins supplied,
  zero skips. Modules include all package draft/catalog/composition/confirmation,
  source renderers, shared rules, delivery/coordinator, webhook/status privacy,
  native status compatibility and package UI contracts.
- `node --test tests/custom_package_*.runtime.cjs`: 41 tests pass.
- The existing offline browser runner passes at 1366x1000 and 390x844. Its
  first fictional send receives 409; no fictional delivery occurs. A fresh
  preview returns a new confirmation, and the subsequent explicit send carries
  it and succeeds once. Reopen, save uncertainty and signed download coverage
  remain. providerRequests=0; externalRequests=0. Both temporary browser
  contexts are closed at completion.
- The final mobile changed-review screenshot was visually inspected: checked
  forms remain, Send is absent, the explanation and review control are visible.
  Existing desktop/mobile layout review still applies; no PDF output changed.
- `git diff --check` passes. Full regression remains for the assembled release
  candidate; no new full-suite claim.

Private screenshot/receipt location remains the October 22 workspace's
custom-package-ui-review-2026-12-04 directory. Those are fictional browser
fixtures, not authenticated production or live-provider evidence.

## Remaining

Reconcile catalog availability and supported separate disclosure/listing
composition before release. Coordinate schema/API activation, readiness/full
regression/CI and fresh cost gates, then obtain actual completed-provider and
canonical production evidence. Do not reset/resend existing reserved QA records.
No hosted mutation, real invitation/message, deployment, preview or charge.
