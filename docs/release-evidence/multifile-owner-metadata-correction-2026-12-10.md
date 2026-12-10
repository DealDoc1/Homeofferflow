# Fixed owner QA metadata correction — December 10, 2026

Outcome: verify actual separate-file signing through the existing owner tool with
provider-compatible string-valued metadata. Scope: pure metadata encoder, fixed
QA specimen, exact prior-rejection guard, unchanged owner controls with clarified
copy, shell259 and regression tests. Baseline production289f91d027fe11248ba5ab3c4b376968aeaa0572,
READYdpl_xvkjzxzJPuXW95nGpZ82imVchr1n. Automatic Git deploys remain disabled;
no routine previews, paid API calls, credential exports or migration required.
Required evidence: focused/full tests, exact-source byte/map equality, exact-head
CI, current cost/headroom gates and canonical test with strict provider readback.

Solev1 attemptf9e1c1e5-7c00-418c-bb37-2b81f1cdef7b rejected422 with no ID.
Persisted value-free diagnostic:request_validation,fields[metadata]. It remains
untouched. Published SignWell SDK declares metadata Hash<String,String>:
https://gemdocs.org/gems/signwell_sdk/0.1.0.pre.alpha.8/SignWell/Models/DocumentRequest.html
and schemahttps://apis.io/schemas/signwell/DocumentRequest/ corroborates it.
New builder had structured lists/maps, unlike working prior buyer QA strings.

lib/signwell_metadata.provider_payload creates a nonmutating transport copy;
structured values become canonical JSON strings, over500-character values become
sha256 digests, malformed/nonfinite values or invalid keys/count fail locally.
No change to PDFs, all15 fields, recipients, controls or test-mode requirements.
All original file/layout/combined hashes remain pinned and passing actual-source
checks. The held customer package candidate separately checkpoints the same
transport-only correction at73584e16 with71 focused tests; internal structured
preview/retry contracts remain intact. This owner release has no customer API.

Corrected fixed revisionseparate-file-package-provider-2026-12-10-v2 is distinct
from v1. Before any v2 coordinator/source read or reservation on Send, require
approved owner/admin and exact v1 run ID/revision/operator/source/layout,
phaseunconfirmed, literaltestmode,HTTP422,no document ID/no exception and exact
metadata rejection diagnostic. Timeout/500/started/different field or identity
all block. v1 is not reset, renamed, deleted or reused. v2 has the existing one-
attempt durable reservation and uncertain-response no-retry protections. Read-only
Check creates nothing. Guard tests cover identity/operator and unsafe prior states.

Initial focused21 QA/boundary tests passed with real private sources and all
original pins, no skips. Existing metadata encoder pure tests also included in
final full suite. UI control behavior unchanged; copy explicitly preserves v1.
Existing phone owner-control visual review applies; no PDF geometry changed.
Full regression result and final release facts to be appended after verification.
Public count remains2/4; package four migrations and native/device release held.

Final full3,472 tests OK/29 existing skips in63.564s; log
/private/tmp/hof-multifile-metadata-v2-full.log. Later Invalid fixture PDF diagnostic
is expected negative-test output. Whitespace clean. Rolling24h deployment count6
verified at07:09UTC (complete boundary present), safety limit12. Existing last
fresh dashboard credit use0.39/20 at06:42UTC; refresh before dispatch, protected
release will independently recheck spend/capacity. No v2 provider call yet.

CI48493378298 stopped at committed whitespace: copied pure metadata test had one
extra blank line at EOF, missed by working-tree-only diff check before staging.
Removed that blank line, checked full committed comparison against production.
No code/test behavior changed, no full local rerun needed. Read-only live boolean
query confirmed all v1 guard predicates/operator/source/layout/no-ID facts true.
Fresh dashboard07:12UTC included credit0.40/20 (19.60remaining,3reserve).
