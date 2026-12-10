# Fixed separate-file owner QA capability

Purpose: finish actual separate-file provider verification using the existing
signed-in owner tool and server-side connection, without a new local credential
grant/export or deploying the gated customer package APIs first. Isolated source
base668afd4649e892699da6904a4ca1167d5c8ea753; GitHub main same revision and Vercel
project latest production READYdpl_DuWQXMTFuq4SWwMapNVmPMZFv5XF freshly read.
No provider or deployment action yet. Public enhancement count remains2/4.

Only existing approved owner emails plus platform-admin authorization may invoke
strict check/send actions with no body overrides. New fixed revision
separate-file-package-provider-2026-12-10-v1 uses existing hof_qa_runs unique
reservation before provider side effects. One attempt only; unknown responses
cannot create/resend. Canonical explicit test-mode/header transport retained;
readback verifies exact fields, required flags, controls, metadata, recipients,
parallel invitations and file-local membership before sending. New wrong-file
membership guard preserves established single-file behavior. No configurable
recipient, PDF, source, URL, account or revision. Credential stays on server.

The existing buyer-source loader is extracted unchanged, preserving exact private
source hash/path/revision and current owned IABS ID/version checks. AST comparison
confirmed every existing customer top-level function unchanged; only the existing
buyer QA wrapper changed and two QA helpers were added. Existing QA runs and
revisions remain intact. Pure agent_document_package and completion-control
modules copied byte-for-byte from reviewed customer candidateb7e3886a; no customer
API/selection/send capability, schema or migration is activated by this release.
An exact import-boundary test allows only the two fixed QA consumers of the
composer; another checks that the multi-file builder is reachable only by its
fixed QA module and that customer package preparation endpoint remains absent.

Actual-source equality with the previously prepared customer-path specimen:
-files, all15 fields and both known QA recipients compare exactly equal.
-first PDF3pages/6fields, agreement + one informational IABS, SHA256
 02f78245049380744983256bc198a435cd47ed8c7b6fdb835a7bea8d835ad0e8.
-second PDF6pages/9fields, notice, SHA256
 9b92534083dadeb7516b6e5033e31191e72f78ea1f1dc6e3e329394823e16b89.
-layout pin8dc35f706451c749fc7557be4bb57d334cf3a24227f154360566499d9961e44f.
-local combined preview0a399e317f90b09f9e80e6a59976a26a308eeca93edd4457abd1046371d58d3b.
Only the two original separate PDF bytes are sent by the test. Combined preview
is local/tracker evidence; it is not a substituted single-file provider test.
Private PDFs/manifest/PNG execution-page renders remain outside Git in
October22/multifile-owner-qa-private-2026-12-10 (directory0700/files0600).
Renderer source files/coordinates unchanged. Agreementp2 and noticep6 visually
reviewed, readable fictional names and execution lines. Existing bundled buyer
signed-PDF proof is not proof of this new topology; actual completion still needed.

Old local launcher never made a provider attempt. Its private artifact directory
now contains a disabled/superseded marker at provider-attempt-v1.json, so its
existing create guard refuses another path. This is a local retirement marker,
not a fake provider attempt/document ID. Do not remove it or invoke that launcher
independently. New owner tool is the sole intended fixed-specimen launch path.

Verification:
-58 focused QA/rules/completion-controls/readback checks OK,0 skips with private
 sources;21 boundary/source checks also OK,0 skips (some overlap).
-Actual owner control JS executes against a fictional DOM/fetch: initially
 disabled, check-first enables only not_started, uncertain/retained attempts stay
 disabled, fixed action bodies and no echoed private provider error/URL.
-First full run surfaced missing IABS hash in the test environment and the
 original exact-one-QA-consumer assertion. Supplied the already-reviewed hash;
 updated the exact allowed consumers to include only the second fixed QA module,
 and added the stricter no-customer-activation boundary. No baseline tests removed.
-Final full3,462 tests OK/29 existing skips in63.324s with actual private sources.
 Logs:/private/tmp/hof-multifile-owner-focused-final.log,
 /private/tmp/hof-multifile-owner-boundary.log,
 /private/tmp/hof-multifile-owner-final-full.log. Later Invalid fixture PDF output
 is an expected negative diagnostic, not a suite failure. Whitespace checks pass.
-Actual HTML/CSS/handler disconnected fixture reviewed at390px: no horizontal
 overflow, disabled initial Send, fixed Check action, then deliberately unconfirmed
 fake Send disables another attempt. Desktop screenshot attempted at1024px; do
 not count its cropped capture as full desktop visual proof. No live fetch from
 fixture (CSP connect-src none and mocked fetch). Artifacts:
 /private/tmp/hof-multifile-owner-visual. Viewport reset; loopback server stopped.
-Shell258 prepares owner controls refresh. Git deployment config remainsfalse.

No new secret/grant, customer/partner message, provider/model request, new charge,
application/tracker/schema write, preview or deployment. This QA capability is
not customer package launch. Next exact-head CI/golden PDFs, committed preflight,
current production schema/cost/headroom/target checks, one intentional protected
prebuilt release and canonical authenticated owner-control verification. Then
run/check the sole fixed provider attempt; final e-sign acceptances need their
normal action-time approvals and completed-PDF review. Retained buyer proof,
customer package four migrations and native/device release remain independent.
