# Listing documents in custom packages — December 4, 2026

## Outcome and scope

On top of 2a17326e, saved TXR-1101 seller listings and TXR-1102 lease listings
can be selected with the consumer notice and saved IABS in the local custom
package workflow. Both libraries have a starter action. New listing interviews
consume the same short-lived, name-only handoff as representation forms; saved
legal terms are not overwritten. Client emails remain in the owner package.
Worker v250 and the package asset version cover this assembled candidate.

This is implemented/tested/UX-reviewed locally, not deployed. PR1497 still
contains the earlier CI-passed candidate, not these later checkpoints.

## Server behavior

The adapter uses the existing owner/source-verified listing renderer and its
actual assembled fields, checkbox groups and conditional rules. It does not
rebuild a primary-only map over appended disclosure or continuation pages.
Signer resolution and rendering share one resolved professional context. Existing
broker/associate selection, parallel invitations and the seller foreign-person
answer gate are preserved. A listing cannot combine with another representation
agreement or an unrepresented showing form.

The listing checklist identifies an embedded IABS in prepared-form coverage.
Its actual included-page digest must match the package's owner/version-bound
IABS snapshot before review/send. It is included once, without signing fields;
a mismatch refuses preparation instead of silently substituting another copy.

The preview adds safe listingPacket details: included labels, pending labels,
other separately prepared documents and remaining delivery actions. Required
pamphlet/report delivery is not implied by a signing packet. Those details and
all rendering inputs are bound through the existing content/review fingerprint.
The dashboard escapes them and displays pending items explicitly as not included.
Seller disclosure TREC-55-1/TREC-61-0 still use their separate existing workflow;
this checkpoint does not claim an owner-record adapter for them.

## Verification

Final full regression: 3,490 tests in 69.627 seconds, 21 skips, no failures.
The first run found two obsolete UI assertions (old asset version and buyer-only
prefill allowlist). Corrected those tests; production code was unchanged by that
correction. Removed an accidentally imported fixture TestCase from discovery to
avoid counting its existing cases twice. Corrected final full suite passed.

88 focused Node tests pass, including listing review escaping, name handoff,
existing listing interviews, package recovery and offline worker behavior.
Focused Python package/preview/content/rule tests pass. New listing API tests
exercise both listing types and broker/associate plans, actual manifest/control
preservation, same contacts, IABS mismatch refusal, foreign-person refusal and
incompatible representation choices. No provider request in tests.

Recovered original blank sources from Downloads and checked exact hashes:

- TXR-1101: eeec91ef481059834262cf7f842afc045bf17c09b5be9e79fe2508112310b068
- TXR-1102: 30ae702ee94d71fc2aec5717f0d1b6d78b4fea53b5b418f7d74b39f658e44657

No signed customer/QA copy was substituted for a blank source. Full regression
also supplied the existing verified buyer-source directory and IABS digest.
The new real-source API test exercises two-client associate and single-broker
long/Unicode cases for both listings. It independently compares every resulting
page content stream and source-specific field against the existing standalone
rendering path: identical. An assembled controlled synthetic packet also retains
its exact PDF bytes and all completion rules in the new envelope. No renderer
or geometry changed; no newly changed PDF pages needed visual review.

Offline browser checks pass at 1366x1000 and 390x844: all four libraries, seller/
lease starter→save→select prepared forms→signer/contents review, plus existing
buyer uncertain-save/reopen/stale-review recovery/fictional send/signed-download.
All traffic intercepted: externalRequests=0, providerRequests=0. Listing review
screens visually inspected for both listing types on phone and desktop.
Private screenshots/receipt: sibling listing-package-ui-review-2026-12-04.
Private initial/final regression logs and SHA-256 manifest:
sibling listing-package-release-verification-2026-12-04 (0700/0600).

## Release boundary and next work

Completed-provider package evidence, coordinated package table/snapshot RPC
migrations, exact live schema readiness, final exact-head CI, fresh capacity/cost
checks and intentional production/canonical verification remain. Continue the
remaining disclosure owner-record adapter and audit source-draft reuse across
standalone/package requests before launch. Only same-package retry/version
protection is evidenced here; no cross-package reservation guarantee is claimed.
No hosted mutation, live invitation, push, deployment, installation, paid feature
or customer/partner message. Automatic Git deployment configuration stays off.
