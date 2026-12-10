# Package file-local signing verification

Outcome: preserve each chosen source document and its signer fields when sending
one custom package. Scope: shared SignWell readback guard, adapter regression,
and a fixed private separate-file provider QA operator. Production base is the
verified AI release668afd4649e892699da6904a4ca1167d5c8ea753; merge preserves
its AI helper/API unchanged. Shell258 supersedes production257. No PDF renderer,
coordinate, signer invitation order, document choice or UI change.

The previous flattened field comparison accepted unchanged field identities
moved to another source file. Multi-file readback now verifies outer file count
and each file's exact field membership, including empty informational groups.
Existing recipient/type/geometry checks remain. Adapter tests verify a wrong
file response retains the tracked document ID and performs zero sends, including
on retry, across all three storage adapters.

Focused actual-source workflow:54 tests OK/0 skips. Operator/request/adapter
checks before filesystem durability addition:34 OK/0 skips; final operator
checks:11 OK. First full suite:3,601 tests OK/48 existing skips. Final full suite after directory-fsync and symlink-journal protection:3,603
tests OK/48 existing skips in63.654s. Log:/private/tmp/hof-packages-multifile-final-v2-full.log.
The later Invalid fixture PDF diagnostic is an expected negative fixture, not
a failed test. No tests call live providers.

The operator accepts only the exact reviewed private specimen SHA256
8b53e941c5cef4ee222019e2252a71d8ea56144b7815c6c736afe15c7b99dd7d,
test mode, draft creation, two known owner QA inboxes, parallel invitations,
and reminders disabled. It first verifies access to retained completed fictional
buyerfdaf5aae-6ddd-48af-a76d-d1dc0e2d4136. Creates/sends each reserve a durable
one-attempt journal before network access; uncertain responses cannot be retried.
Credential comes from process environment only; no value/body/signing URL output.
Private artifacts remain outside Git; no credential or private PDF was added.

The retained bundled buyer packet completed and passed its15-field/PDF check.
That proves only the bundled topology. This separate-file specimen has not been
created/sent/completed with SignWell yet and cannot substitute for that gate.
Vercel connector does not expose the sensitive signing credential; local CLI has
no existing login. New CLI access was presented for action-time confirmation;
no grant accepted in this checkpoint. Four reviewed migrations remain pending.

No customer/partner message, model generation, provider create/send, production
schema change, preview, or deployment in this checkpoint. Automatic Git deployment
remains disabled. Complete exact-head CI and actual multi-file provider proof,
then coordinate migrations and intentional protected prebuilt release with fresh
headroom/cost and canonical checks. AI review remains live independently.
