# Package completion controls — December 4, 2026

## Bounded outcome

Preserve existing source-specific checkbox and conditional requirements in a
multi-file custom package. This is a prerequisite for combining listing packets
and consumer notices, not an enablement or release of those catalog rows.
The already CI-passed PR1497 candidate remains untouched at bf0d10f7/f73c2ea1.
This independent local branch starts from f73c2ea1.

## Implementation

Extract the existing listing composer's completion-control validator into
lib/signwell_completion_controls.py and retain the listing wrapper's behavior.
The multi-file envelope now accepts renderer-owned checkbox_groups and
conditional_rules per document. It validates references within that source file,
rejects cross-signer actions and duplicate field/group identifiers across files,
and enforces the existing ten-rule limit across the whole envelope. Field page
numbers, geometry, API IDs and recipient assignments are unchanged.

Only nonempty control keys are emitted: the provider previously rejected an
empty checkbox_groups key. The metadata includes a SHA-256 control digest only
when controls exist. This binds changed requirements to the existing tracked
request fingerprint without changing identity for previously supported empty-
control packages. Shared tracked delivery and retry policies are unchanged.

## Verification

102 focused tests pass, two optional exact-private-source rendering tests skip:

    python -m unittest tests.test_package_completion_controls \
      tests.test_agent_document_package_rules tests.test_listing_packet \
      tests.test_lease_listing_packet tests.test_signwell_controls \
      tests.test_custom_package_bundled_forms tests.test_custom_package_preview \
      tests.test_custom_package_review_confirmation \
      tests.test_signwell_delivery_adapter tests.test_signwell_delivery_coordinator -q

Eight new tests exercise two-file preservation, immutable controls, changed
requirements changing delivery identity, provider readback refusing dropped or
weakened requirements, cross-document/cross-signer references, duplicate IDs,
request-wide limits and malformed controls. An actual synthetic 11-page listing
composition with appended controlled pages preserves its PDF bytes, page offsets,
fields and control references through the package envelope.

Compared the previous f73c2ea1 composer against current code with identical
ordinary, controlled and Unicode-answer synthetic inputs: every page stream,
page dimensions, field map, manifest, control list and content fingerprint match.
The entire no-control package payload also matches the prior implementation.
These are synthetic equivalence checks, not actual-source or provider evidence.
No PDF rendering code, page content, geometry or UI changed; no changed pages
needed a new visual review. No full release suite was repeated for this partial
integration; rerun the full suite when the next assembled candidate is ready.

The first focused run exposed one older malformed-input fixture with missing
api_id values. Its unrelated bad-PDF/duplicate-code/mode assertions now use valid
unique field identifiers so they reach the intended checks. The final run passes.
The corrected equivalence comparison succeeds. No provider request occurred.

## Remaining scope

Listing/seller-disclosure catalog rows still open separately. Their owner-record
adapters, included-document completeness and pending-step review must be wired
before enabling combined selection. These controls are not yet passed from those
adapters. Completed-provider package evidence, coordinated table/snapshot schema,
full assembled candidate regression/CI, current cost checks and canonical release
verification remain required. No provider call, invitation, live schema change,
push, migration, deployment, installation, customer/partner message or charge.
