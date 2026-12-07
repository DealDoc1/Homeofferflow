# Reproducible amendment QA layout evidence

Outcome: prepare reliable current amendment QA evidence without treating PDF
serialization differences as visible layout changes. Scope: offline QA layout
fingerprinting, amendment manifest generation and focused regression. Production
remains `606c72fc`; no application/API/renderer, source, signing map, database,
credential or provider transport is changed. No deployment is needed.

The expired amendment run `8d192fb8-76fd-4236-9040-d3f21f1bbf24` and document
`521119a1-e2d8-41eb-86c9-c200d0096622` were read without modification. Its
source/map pins match current code. The original row fingerprint remains
`f342d48b097ea0c7414aa69c460aeb90`. A failed whole-PDF byte comparison prompted
investigation; original evidence already records serialization differences.

Actual seven-page builds under independent PYTHONHASHSEED=1 and =2 produced
different PDF and legacy layout hashes. All seven Poppler 72-DPI PNG pairs are
byte-identical. Sorting the extracted glyph records and excluding nested raw
content-stream hashes made glyph/field/semantic-case evidence identical.
The legacy layout hash had included extraction order and those stream hashes,
so equivalent layouts could falsely appear changed across Python processes.

The new explicit `visible-glyph-positions-v2` fingerprint canonically orders
all glyph records, preserving duplicates, their fonts, positions, dimensions
and sizes. It retains complete field properties and case coverage/offsets;
only nonvisible case content-stream checksums are excluded from this layout
pin. Those checksums and the exact PDF checksum remain in the full manifest.
The amendment preparation script now labels its fingerprint revision.

The existing purchase CLI's legacy fingerprint contract and fixed reviewed
pin `f9f006620d97dccce36b273f52544788d7c664e453b199d98e74e694d9cbaf34`
are preserved and tested. No historical hash or approval is relabeled as v2.
Source pins, bitmap review, actual signing and completed-PDF review remain
separate requirements; this helper is not a comprehensive PDF visual verifier.

Verification:
- A regression failed on equivalent nonoverlapping drawing order and raw
  stream-hash differences before the correction.
- 56 focused tests pass across canonical/legacy fingerprints, amendment and
  purchase builders/operator protections and showing-expiry protections. The
  final extra font/page-size assertions also pass in the five canonical tests.
- Actual CLI preparation in two independent hash-seeded Python processes
  produces the same v2 layout pin and field hash, retains all seven stream
  hashes/five cases/24 fields, and records nothing_sent=true.
- Changed text, position, font, size, page size, signing rectangle/page/required
  state and semantic case coverage invalidate the pin. Input manifests and
  diagnostic checksums are not mutated.
- Raster pairs and equality manifest are outside Git under the second
  workspace's `amendment-layout-probe-2026-11-29/`. This is raster equality
  evidence, not a newly completed signed-PDF visual review.
- Fresh ordinary preparation and manifest are outside Git under the second
  workspace's `amendment-canonical-layout-2026-11-29/`, directory 0700/files0600.
  Source SHA `d12909bcbd014080948eb6f9771231ba1b1d98c64eaf07e87ab0faa1118b8d36`;
  fields SHA `8b7e2fc87889ab1816e534be095edb0897d3ffc130d762025e70781f525ca6ee`;
  new v2 layout SHA `a9fae3131eafa8a2d2b9e5a86f87d473b348f8f7e2fd391d0d8234f94eef8ff7`.
- CLI output/manifest revision and unchanged no-send path are the operator UX
  review. No public UI, new native screenshot or customer-PDF change is claimed.
- Whitespace passes. No full application regression was repeated for this
  offline-only checkpoint; no release candidate or deployment is requested.

The missing amendment completed-provider review remains open. Its replacement
revision/expiry guard has not been implemented or sent in this slice. Continue
that preparation using this explicit versioned evidence, preserving the old
reservation and confirming source/map/capacity before any justified replacement.
Showing replacement signers remain at final disclosure pending the existing
packet-specific approval question. No new signing action, email, provider
request, charge or database write occurred here.
