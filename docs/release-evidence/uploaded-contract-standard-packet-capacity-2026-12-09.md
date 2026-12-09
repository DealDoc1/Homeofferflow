# Uploaded review: accept the standard product packet — December 9, 2026

## Reproduction and bounded correction

Preparing real-renderer fictional provider input reproduced a release failure:
the ordinary12-page TREC20-19 product PDF was2,112,249 bytes, exceeding the old
2,097,152-byte review limit. No provider request was made. The preserved combined
release branch remains at3050e3e9; this correction is on the separate local branch
codex/contract-review-pdf-capacity-dec9 in the same checkout. Remote PR1497 still
contains the earlier fbee2674 tree; its green CI does not cover this change.

Raised this review's raw-PDF limit to3MiB in validator/API/browser copy and guard.
Other attachment/image uploads are unchanged. Page cap25, one request after
consent/quota, model/1600 output-token cap, privacy/role/auth and disabled default
remain intact. Raw3MiB stays below Vercel's default4.5MB request cap; no large-body
beta, memory change, storage service or upgrade. Existing installed shell255
retires stale public code. PDF rendering/signing geometry and schemas unchanged.

## Verification

47 focused Python checks pass. Added a real ordinary product-packet regression
through the API with the provider mocked; input accepted and forwarded once after
quota. Valid padded PDF accepted at exact boundary; one extra byte rejected.
Full final candidate3538 tests in59.028seconds,48 skipped, success. Log:
/private/tmp/hof-ai-capacity-full-20261209.log. Expected invalid-fixture/negative
case messages are distinct from the successful unittest summary/exit.
Existing service-worker runtime checks pass. Actual-source UI at390x844 and
1280x1000 accepts a PDF over2MiB, refuses3MiB+1 before any review request, renews
consent on selection, and preserves citation navigation/focus/account cleanup.
Both final screenshots visually reviewed:3MB copy legible and controls reachable.
External/provider requests0. Artifacts: /private/tmp/hof-ai-capacity-ui-20261209.

Prepared a12-page fictional real-renderer PDF, credential-free exact request,
expected observations and SHA256 manifest in private directory
/private/tmp/hof-ai-provider-preparation-20261209. Generation forbids sockets and
mocks the helper's single HTTP call; manifest explicitly says no live verification.
Verified closing-date/provision evidence on page6 and blank execution on page10;
rendered pages6,8,10 inspected. No renderer change or broader geometry claim.
Preparation script and licensed output stay outside Git. No customer data used.

## Remaining launch evidence

No paid call, email, provider send/signature, protected-key read/change, hosted
schema/environment/flag change, cloud build, preview or production deployment.
Support follow-up and at-most$0.05 existing-credit fictional model test approvals
remain pending. Correct paid key/project mapping, actual provider proof, updated
exact-head CI and coordinated four-migration/capacity/canonical checks still
required. Do not count this local fix as deployment2 or3.

Current hosting references read:
https://vercel.com/docs/errors/function_payload_too_large
https://vercel.com/changelog/vercel-functions-now-support-request-bodies-up-to-20mib
