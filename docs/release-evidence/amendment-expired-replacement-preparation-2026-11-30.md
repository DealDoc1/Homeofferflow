# Protected amendment replacement preparation

Outcome: allow one necessary fictional replacement for the exact expired
TREC-39-11 matrix without resetting its historical attempt. Scope: fixed
amendment QA recipe, read-only pre-reservation guard and focused tests.
Production remains the verified showing-QA release `606c72fc`; this slice is
local only, with no deployment, provider request, new fee or database write.

Historical run `8d192fb8-76fd-4236-9040-d3f21f1bbf24`, scenario
`2d305081-626a-492e-a92c-29b38d184956`, document
`521119a1-e2d8-41eb-86c9-c200d0096622` and its exact QA/source/packet/field pins
were independently read. The November 29 provider inspection confirmed expiry.
November 30 ledger readback still shows running, no visual review, unchanged
full-row fingerprint `f342d48b097ea0c7414aa69c460aeb90`, and zero runs for the
new revision. No old record was edited or relabeled.

Fixed new revision: `trec-39-11-placement-2026-11-29-expired-replacement-v3`.
Before any source download or new reservation, the guard reads only the exact
historical run and provider document, refusing redirects. The running ledger
identity, original packet/field checksums, reviewed source commit, created test
receipt, matching provider metadata/name, two approved recipients, parallel
signing and expired test-mode status must all match. Passed, failed or unknown
visual reviews, non-running receipts, active/completed/ambiguous documents,
missing/duplicate records and provider errors fail closed with fixed wording.
The existing unique coordinator reservation still protects races and ambiguous
responses. Recorded new attempts never invoke the preparation/send path twice.

The replacement name/subject/message and metadata identify its historical
predecessor. Approved source, renderer, customer signing map, five cases,
seven pages, 24 fields, required flags and simultaneous invitations are
unchanged. No client-selected settings, new inbox, credential access or public
API contract is introduced. The deployed showing guard is untouched.

Verification:
- 73 focused tests ran with one opt-in private-source skip. The existing
  private source directory then enabled the follow-up transport suite: all
  eight tests passed, including that previously skipped byte-preservation case.
- Covered: pure predecessor identity/expiry/checksum/review checks; owner and
  admin access; source-gate sequencing; read-only provider access; redirect and
  failure handling; fixed sanitized errors; only the new reservation written;
  old receipt immutability; concurrent/recorded attempt protection; actual-source
  amendment shape, Unicode continuations and every Buyer/Seller count; existing
  purchase, showing, readback and signing-verifier behavior.
- Actual fixed payload validates with the unchanged 24-field hash
  `8b7e2fc87889ab1816e534be095edb0897d3ffc130d762025e70781f525ca6ee` and source
  `d12909bcbd014080948eb6f9771231ba1b1d98c64eaf07e87ab0faa1118b8d36`.
  The explicit visible-glyph-positions-v2 layout remains
  `a9fae3131eafa8a2d2b9e5a86f87d473b348f8f7e2fd391d0d8234f94eef8ff7`.
  See `amendment-canonical-layout-2026-11-29.md` for seven-page raster equality,
  retained diagnostic hashes and the separate signed-PDF review boundary.
- Source UX review confirms existing owner controls, fixed nothing-sent error
  wording and reserve-once recovery. No public layout or new screenshot is claimed.
- Source/renderer fixtures and deployed showing recipe remain unchanged.
  Whitespace passes. Full application regression is deferred to the isolated
  final release candidate, with fresh capacity/cost checks and one intentional
  prebuilt release when that bounded batch is ready. No routine preview.

Implemented and locally verified, not deployed or provider-verified. Do not
send through a raw API key or reset the old reservation. Before any necessary
replacement, isolate this diff onto fresh production, repeat the exact-source
layout comparison there, pass full/CI/release gates and confirm included test
allowance. Both future fictional signatures and final provider-PDF inspection
remain required. The separate showing-packet disclosure question remains pending;
no final signing action is inferred from the standing roadmap authorization.
