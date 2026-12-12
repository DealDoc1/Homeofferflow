# Reviewed disclosures in custom document packages — December 6, 2026

## Batch contract

Agents can select an owned, currently reviewed seller disclosure (and its water
notice when present), review it alongside saved forms and send one tracked
package. Scope: source discovery, selection/catalog, composition, signing
context and picker/review UI. Last recorded production is a8e28221; no production
change in this batch. Local verification only: automatic Git deployments remain
off; no hosted schema changes, signing invitations, messages, new charges,
preview or production deployments.

## Implemented locally

- TREC-55-1 and dependent TREC-61-0 are selectable for seller packages.
  Seller-only documents use the reviewed disclosure workflow; records already
  naming buyer receipt signers remain in the separate disclosure workflow.
- Existing APIs accept optional disclosureIds in addition to agreementIds;
  disclosure-only packages may use an empty agreementIds array. Existing
  agreement-only request and response shapes remain supported. Strict request
  fields reject browser-supplied PDFs, fields and answers.
- Prepared discovery accepts optional includeDisclosures. It checks owner,
  cached current render revision, absence of known delivery journals/bindings,
  and current durable per-seller review evidence. Sources, review proofs and
  reservations are read in bounded batches. Public results include safe names,
  property, document codes and availability; no answers, proof records or
  unrelated request identities.
- Loading/preview/send recheck current owned sources, every seller's review,
  names/order, brokerage, selected contents and property. The disclosure must
  match the listing address even when the package has no property saved.
  Extra water forms, omitted selected forms and named buyer receipts fail
  visibly. One disclosure record supplies both TREC documents when water applies.
- Composition calls the shared reviewed disclosure preparation adapter. Existing
  source PDF bytes and source-specific signature/water/continuation maps stay
  in their own file, alongside the other prepared files. Simultaneous signer
  invitations remain configured. Optional IABS is included once, information
  only, with unchanged disclosure page streams and no added signature fields.
- Disclosure source/version/review references are included in reviewed delivery
  identity, then reserved with ordinary sources in one atomic RPC before any
  provider creation/recovery. A changed review cannot reuse an earlier confirmed
  package fingerprint.
- Picker/confirmation distinguish source type as well as UUID, including equal
  IDs in the two source tables. Other-request records are disabled; the property
  is visible beside each disclosure. Missing forms prevent proceeding. Conflicts
  preserve checked sources and require renewed signer review.
- Listing review resolves pending checklist B when the disclosure is separately
  included in this package, while retaining other pending documents and delivery
  steps. No listing PDF is rewritten to claim the separate disclosure is inside
  its file.
- Package asset query is 20261206-disclosure-package; installed shell is v253.

## Verification

- Full assembled-candidate regression: 3,526 tests in 67.302 seconds, 38 skips;
  no failures. Command: runtime Python -m unittest discover -s tests -p test_*.py,
  with both exact private listing source paths configured. Other optional
  private-source/provider checks remain skipped; this is not completed-provider
  evidence. Log: /private/tmp/hof-disclosure-package-full-regression.log.
- Twelve focused integration tests pass. They cover source ownership/proof,
  property and brokerage compatibility, water selection, disclosure-only/IABS,
  exact PDF bytes/maps, typed reservation context, fingerprint refusal,
  additive authenticated HTTP routes, injected-field refusal, catalog discovery
  privacy and bounded/failed lookups.
- Earlier focused workflow run: 412 tests, 3 skips, before the final five
  integration checks and listing-address guard. The final full run includes
  those additions.
- All 51 custom-package Node runtime checks pass.
- Offline Chrome journeys pass at 1366x1000 and 390x844, using actual catalog,
  UI script, CSS and production error sanitizer. Four transaction libraries,
  existing buyer retry/download, seller/lease reviews and new disclosure/water
  package are exercised. New requests carry separate agreement/disclosure IDs;
  equal UUIDs do not collide. No external or provider requests.
- Final phone disclosure picker, signer review and reachable Send control, and
  desktop picker/review screenshots were visually inspected. Plain labels,
  legible contrast, visible property, disabled incompatible sources and retained
  conflict selections are confirmed. Private artifacts:
  sibling disclosure-package-ui-review-2026-12-06/receipt.json and PNGs.
- No PDF renderer or coordinates changed. Tests compare the exact shared
  disclosure PDF/fields and, for appended IABS, unchanged disclosure page
  streams. The preceding shared-adapter checkpoint covers ordinary/water,
  one/two-seller and long/Unicode preparation.
- Whitespace and JavaScript syntax checks pass. Initial expected catalog/cache
  test assertions were updated to the new behavior. The first browser fixture
  incorrectly expected an address input (this early package uses saved form
  addresses) and retained an obsolete pending-disclosure summary; both were
  corrected before the final verified run.

## Remaining release work

Actual provider completion for the assembled package, required coordinated
schema installation/readiness, exact-head GitHub CI, fresh Vercel capacity/cost
checks, one intentional release and canonical production verification remain.
No live signing or production-ready claim is made. PR1497 still contains the
older candidate and older CI. Four launches remain 1/4 until #2 is deployed and
production-verified.
