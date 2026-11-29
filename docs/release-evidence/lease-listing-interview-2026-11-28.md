# Lease-listing guided interview — November 28, 2026

Implemented, focused-tested and locally browser-reviewed. Not deployed.
Baseline: production revision `d3b863fb4fd2f5ca96fbd86ca846bc4b6e6b5217`.
Builds on saved-draft checkpoint `8288ec5d` and preview checkpoint `91d554b4`.

## User outcome and scope

`hofOpenTxr1102Draft` provides six steps: landlord/property, agreed term and
compensation, marketing, property representations/authority, documents and
optional rental preferences, then review and brokerage signer role. Saves
use the authenticated create/update APIs; reopening uses the owned draft and
its saved version. Successful saves hand off to Prepared documents. Interview
submission never sends an invitation.

Compensation has no invented default. Percentage, other compensation, renewal,
sale and other-broker share choices follow the lease source's own semantics.
Branch changes clear obsolete answers. Rental flood stays requested; lead
stays requested until the construction-age answer excludes it. The checklist
describes requested documents, not proof of inclusion or delivery. Landlord
disclosure completion, tenant execution/receipt and report/pamphlet delivery
remain distinct. Optional rental preferences are grouped by topic and show
conditional details only when relevant; they are identified as proposed
preferences, not an executed tenant lease.

Optional office details use the existing authenticated listing context API.
Google address registration recognizes the new form, resolves its own mailing
companions and fills rental city/county without touching the sale/client form.
Manual entry remains available. No paid Places request was made during QA.

The shared listing styles support both dialogs. Prepared-document rows can
reopen a saved lease using its own module. The public lease start remains
truthfully planning-only until coordinated activation: this checkpoint does
not expose a nonworking production start button or enable signing.

Account/epoch checks discard stale asynchronous reads and save confirmations.
During saving, answers are frozen and duplicate taps suppressed. Lost responses,
409 conflicts or incomplete save readback freeze retry and direct the agent
to Prepared documents, avoiding blind duplicate creation.

## Focused evidence

```text
python -m unittest tests.test_txr1102_interview_runtime tests.test_txr1101_interview_runtime tests.test_google_address_autocomplete_coverage tests.test_google_address_races_runtime tests.test_google_address_components_runtime tests.test_ondemand_script_syntax tests.test_txr1102_draft_api -q
```

All 36 Python tests passed, including the embedded Node runtime suites. The
new lease suite has ten Node checks for mapping, stale branches, unchanged
legal terms, account isolation, versioned updates and ambiguous saves. Python
checks compare client constants with the authoritative renderer and feed the
actual JS mapper's output through server validation across four material
branches, including rental preferences. The address regression now checks
lease fields and verifies another form's location stays unchanged.
Log: `/private/tmp/hof-lease-interview-tests-2026-11-28.log`.
`node --check assets/txr1102-interview.js` and `git diff --check` passed.

## Browser review actually performed

`scripts/qa/txr1102_interview_fixture.cjs` serves actual interview JS and page
styles with fictional data, mocked transport and CSP blocking external
connections. Reviewed at 1280×900 and 390×844:

- All six saved-draft steps, Unicode names, readable light input text on navy,
  conditional fields, review and successful saved-document handoff.
- Broker-only compensation removes the stale other-broker share.
- Grouped optional preferences; permitting animals reveals the deposit field.
  Saved payload preserves the entered deposit and unspecified other terms.
- Synthetic HTTP 409 leaves save/back disabled and offers Check saved
  documents; no second request or provider send occurs.

Viewport override was reset. No real account data, PDF sources, API credentials
or provider connections were in this fixture. This is local browser evidence,
not a production or native-device check. No PDF layout changed in this slice.

## Next release work

Complete lease recipient/packet review and send safeguards, including pending
documents and remaining landlord/tenant actions. Coordinate the live form
constraint migration, capability/start entry, cache version and customer code
in one release candidate. Required signing evidence, full regression, current
Vercel headroom, prebuilt release and canonical production smoke checks remain.
No migration, deployment, remote build, external message or paid call occurred.
