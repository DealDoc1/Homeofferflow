# Custom package tracked delivery/status integration — December 4, 2026

## Outcome

Advance original launch 2 after d69001b77c010f697ee410bca5a1f8ea5ae63d29 on
codex/custom-package-drafts-dec4. One combined send now uses the established
private-create, readback-verification and tracked-send coordinator. Owner-only
status refresh, signed PDF download and provider webhook lifecycle are locally
integrated. This is not a deployment or completed-provider signing result.

The current main was re-read through authenticated GitHub CLI and remains
 a8e28221afed5fdceee89a2d2e2488a0f03e6dc8, the candidate's production base.
No fetch/push or remote change. The first restricted read had no connection;
the scoped read-only retry succeeded without changing authentication.

## Reliability and compatibility

- Package claims check verified owner, expected version, updated_at, eligible
  draft/ready_for_review/failed state and existing provider ID before writes.
  The private direct delivery journal increments package version and records
  its content identity. Existing standalone/disclosure adapters retain their
  original data shapes and state handling.
- Sends accept only the saved package ID and saved agreement IDs; recipients,
  PDFs, sources and answers are rebuilt server-side. Provider readiness is
  now reported from existing server flags after preview/dispatch integration.
- Uncertain sends return 503 and advise refreshing the saved signature status;
  the server does not blindly replay the request.
- The original historical package context omitted form answers: changing
  compensation/notice terms without changing signer geometry could reuse an
  old request fingerprint. A new pure shared document_content_fingerprint
  binds saved terms, approved source/render context, profile and appended
  notice/IABS inputs. Only digests enter provider metadata; PDF timestamps and
  delivery bookkeeping do not change retry identity. Separately appended IABS
  bytes are also hashed. Changed terms/source/profile/IABS cannot resume an old
  request. No coordinates or PDF renderers changed in this checkpoint.
- Status and download read only the verified owner's minimal package record.
  Refresh writes use current provider ID/state/time guards; terminal lifecycle
  cannot regress. Completed downloads require all signatures and use private,
  no-store responses. Provider document IDs/journals remain out of the package
  response projection. Callback updates are provider-ID scoped.
- The newer production status API was extended selectively. Compact native
  status responses, session-expiry semantics, deleted-offer filters, signer
  progress and timeline concurrency guards remain covered. Provider error bodies
  and malformed status data now produce safe 502 errors rather than exposing
  provider text in responses/logged errors.

## Verification

Project Python ran the following focused modules with the existing private
buyer source directory and IABS SHA environment pins supplied:

```
python -m unittest tests.test_custom_document_package_drafts  tests.test_custom_package_draft_validation tests.test_custom_package_schema_snapshot  tests.test_custom_package_source_composition tests.test_custom_package_preview  tests.test_custom_package_bundled_forms tests.test_custom_package_content_fingerprint  tests.test_representation_package tests.test_agent_document_package_rules  tests.test_custom_package_preparation tests.test_txr_1501_renderer  tests.test_txr_1506_renderer tests.test_txr_1507_renderer  tests.test_txr_1508_renderer tests.test_representation_professional_context  tests.test_signwell_delivery_adapter tests.test_signwell_delivery_coordinator  tests.test_signwell_standalone_webhook tests.test_signwell_webhook_lifecycle_runtime  tests.test_signwell_status_runtime tests.test_signwell_status_ownership  tests.test_signwell_webhook_privacy -q
```

189 tests pass, zero skips. Stateful offline HTTP fixtures exercise three
record families, rejected-send resume, duplicate/concurrent clicks, accepted
request timeouts, final-write failure, stale claims and callback-first completion.
A package-specific regression changes only its content digest and proves no
additional provider create/send occurs against the old saved document.
Runtime status fixtures cover owned refresh/download, unowned denial,
unsupported actions, terminal guards, native compatibility and error privacy.
All four actual-source composition cases still pass independent page-stream/
field-map comparisons; prior ten-page visual evidence remains applicable because
PDF geometry/content did not change. No new UI/browser verification claimed.
`git diff --check` passes. No full-suite claim; assembled release candidate awaits.

## Remaining launch requirements

Integrate the reviewed dashboard UI and client-name handoff hooks, coordinate
the existing package migration/API release readiness and grants snapshot,
complete full regression and fresh capacity/cost gates, then provider completed
signing/PDF and canonical workflow verification. Do not reset/resend reserved
buyer QA on inference. No live provider call, hosted write, invitation, message,
preview, deployment or new charge. Automatic Git deployments remain disabled.
