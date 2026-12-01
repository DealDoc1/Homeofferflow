# Retained buyer verification diagnostics — December 1, 2026

Outcome: identify the specific failed recovery check without sending or
changing the existing fictional buyer draft. This does not complete buyer
customer launch or authorize a send without exact verification.

## Verified base and scope

Read-only GitHub main inspection confirms
`c296a7bc333a664379ff2e473ad764ca2f5b5d8b` (PR #1495). The durable isolated
checkout's baseline `1f0127e` has the identical complete Git tree
`205948c282c9d6f0bdb04855d34377914a0ad483`. Nine differing paths were
reconstructed through read-only GitHub blob APIs and independently verified
against Git blob SHA-1s, then the complete tree was checked. No fetch,
historical ref rewrite, conflict resolution or pruning occurred.

Checkout: `buyer-recovery-verification-2026-12-01` under the October 22
persistent visualization workspace, branch `codex/buyer-recovery-verification-dec1`.
The old roadmap checkout is not the release base and must not be deployed.

Scope: pure recovery checks, safe Admin failure presentation, actual-source
and handler regression coverage, v248 shell invalidation and this evidence.
No PDF, field map, customer API, schema, credential or recipient changes.

## Authoritative live findings

One Check corrected test action on the existing owner account returned:
same private draft remains unsent. Its ten checks all passed: document ID,
test mode, name, parallel invitations, metadata, geometry/recipients,
completion controls, field set, checkbox groups and conditional rules.
The width/height diagnostic differences were numerically identical values
(for example 46 versus a numeric string rendered as 46); geometry passed.
Do not treat these as displaced fields or make a PDF change.

The recovery's stricter draft-status requirement differs from the older
verifier, which accepts created or draft. That is a possible explanation,
not a confirmed live status: the older UI does not expose provider_status.
The support-directed recovery still requires exactly draft. No guard has
been relaxed on the strength of an inference.

The original retained receipt still has no send_recovery key. No reservation,
signature, send, provider mutation or database write occurred.

## Implementation

The exact verification predicate is now expressed as nine fixed boolean
checks, used by both readiness and the post-claim verification. A failed
read-only Check returns unconfirmed plus the names of failed checks; no raw
provider values, status strings, metadata, recipients, keys or URLs escape.
Send remains disabled. Send requests retain their previous fail-closed
exception, exact-notes CAS and post-claim check. There is no retry or reset.

Reviewed fixed adapter errors may be displayed by textContent. Other errors,
malformed JSON, null responses and transport failures remain generic. This
ports root checkpoint e6659392 onto the actual production base.

## Validation and release boundary

37 focused tests passed with the approved actual blank PDFs and saved IABS
hash opt-in. They include immutable historical pins, strict created-status
rejection, safe failed-check diagnostics, no reservation/send on Check,
single send, CAS loss, state change, no replay, malformed responses and
actual extracted UI handler behavior. No changed PDF pages need rendering.

Offline browser review used the actual extracted production-based handler,
fixed non-network fixture and readable dark preview: initial Send disabled,
Check displays the failed draft-status explanation, Send remains disabled
and Check remains usable. The temporary tab and server were closed. This is
functional presentation review, not live provider-readiness proof.

Full regression completed with exit 0: 3,366 tests in 63.545 seconds,
29 environment-dependent skips. Its durable log is
`../buyer-recovery-verification-2026-12-01-full.log`. Expected negative-fixture
diagnostics after the unittest summary are not suite failures.
No release/cost capacity check has yet authorized a deployment for this
candidate. Automatic Git deployments remain off. The standing roadmap
provides release authority only after full regression, preflight, exact CI,
fresh capacity/cost checks and intentional prebuilt deployment. Approved
source authorization and signing plan are unchanged; rendered signed-PDF QA
remains outstanding for the buyer packet. Do not claim the launch complete.
