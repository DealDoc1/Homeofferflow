# Custom package PDF composition and signer preview — December 4, 2026

## Outcome and scope

Original launch 2 advances on production-base candidate
codex/custom-package-drafts-dec4, after 96b7380bf08c998e49481316dc02796ff120254f.
The new authenticated preview rebuilds approved-source PDFs, the complete
selected document roster and signers, without creating a provider request.
Implemented, locally tested and relevant PDF pages visually reviewed; no
customer activation or production verification claimed.

Scope: new append/prepare/preview helpers and one authenticated preview action.
The shared renderer accepts an additive internal include_package=False keyword;
only the new package preparation path opts in. Existing default renderer and
standalone sending behavior remain unchanged. All existing helper ASTs except
the opt-in renderer remain unchanged. Source renderers, composition library,
coordinate maps, API routes for other transactions and signing guards are not
replaced from the historical branch.

## Correctness

The actual-source test found that the historical append helper dropped the
notice's _for_signing flag. That would paint client names in notice signature
areas even for a signing copy. The port now explicitly forwards the signing
mode to the notice renderer. This is verified against independently composed
expected page streams and signer fields, rather than a mock PDF alone.

Current server-owned package selection and client matching are rechecked before
rendering. Approved/attested source revisions are rechecked. IABS is bound to
its saved owner/version, loaded once into the assembled packet and excluded
from signature fields. Already bundled consumer-notice fields are preserved;
the primary-only map cannot silently replace them. Invitations retain parallel
order in the prepared payload. Combined sending remains unavailable in this
intermediate candidate until the durable dispatch adapter is integrated.

## Verification

Project Python with the existing HOF_BUYER_QA_SOURCE_DIR and verified
HOF_BUYER_QA_IABS_SHA256 supplied:

```
python -m unittest tests.test_custom_document_package_drafts  tests.test_custom_package_draft_validation tests.test_custom_package_schema_snapshot  tests.test_custom_package_source_composition tests.test_custom_package_preview  tests.test_custom_package_bundled_forms tests.test_representation_package  tests.test_agent_document_package_rules tests.test_custom_package_preparation  tests.test_txr_1501_renderer tests.test_txr_1506_renderer  tests.test_txr_1507_renderer tests.test_txr_1508_renderer  tests.test_representation_professional_context -q
```

112 tests pass, zero skips. Approved-source integration calls the actual API
prepare/renderer/composer with httpx.MockTransport and fixed fictional clients.
All database/profile/source responses are local fixtures; no hosted or provider
requests. Default renderer page streams remain identical to their independent
primary-only render. Four actual-source composition cases:

| Case | Pages | Fields | IABS page |
| --- | ---: | ---: | ---: |
| One client / associate | 9 | 15 | 9 |
| Two clients / associate | 9 | 25 | 9 |
| One client / broker | 9 | 15 | 9 |
| Two long Unicode clients / continuation | 11 | 31 | 11 |

Every composed page content stream and signer field exactly matches the
independently composed expected packet. No fields occur on IABS pages.
Negative handler tests enforce authentication and saved-record IDs only;
browser PDF/recipient/owner overrides are refused. Source revision changes
are refused before source download. Missing/different IABS snapshots, duplicate
appendices, and primary/notice continuation offsets have focused coverage.

Ten relevant field-guide pages were rendered with Poppler and visually checked:
ordinary 2/8, two-client 2/8, broker 2/8, long Unicode 2/3/9/10. Signature/date
boxes align to their lines, printed client names are absent from notice signing
areas, continuation text is readable, and continuation initials remain separate
from text. These are unsigned field guides, not completed-provider signatures.

Private outputs (mode 0700 directory / 0600 files), outside Git:
October 22 workspace/custom-package-composition-review-2026-12-04.
Includes unsigned specimens, guides, manifest.json with hashes/page/field
counts, rendered changed pages and three reviewed contact sheets.
Source pins match existing buyer-package-source-recovery-2026-11-27 evidence.
`git diff --check` passes. Full regression awaits assembled release candidate.

## Remaining launch dependencies

Integrate tracked package dispatch with optimistic version/journal handling,
status/download/webhook adapters, then reviewed dashboard UI and prefill hooks.
Coordinate the existing schema migration with activation, run release/full
regression gates and fresh cost checks, and obtain completed-provider evidence.
No migration, provider send, customer message, deployment or charge occurred.
Automatic Git deployments remain off; no preview deployment was created.
