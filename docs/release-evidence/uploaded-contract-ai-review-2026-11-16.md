# Agent review of an uploaded resale contract

The existing agent Offer Review tab now has a separate Gemini contract
review for Texas 1–4 Family Residential Contract (Resale) PDFs and visible
attachments. Findings cover water, brokerage compensation, addenda,
seller disclosure, dates and execution blanks, with PDF page numbers where
available. They are observations for agent review. No document editing or
transaction action occurs. The app does not store the submitted PDF or
review. Changing accounts clears the displayed results and aborts the
browser request.

The existing AI endpoint has a separate mode and keeps its prior offer
review contract. The new mode checks a verified agent profile, explicit
permission, PDF size and page count, and the existing service-only rate
limit before one inline Gemini request. Limits are 2 MB, 25 pages, four
requests per agent per hour and thirty across the workspace per hour. It
uses no search grounding, remote file upload, or automatic retries.

42 focused tests and offline Chrome at 390px and 1280px passed with mocked
provider behavior and fictional inputs. The browser exercised consent,
page references, output escaping, and account changes. No contract was
sent to Google and no live model or database call was made.

Activation is disabled by default. Before enabling
`ENABLE_GEMINI_CONTRACT_REVIEW=true`, verify that the configured
`GEMINI_API_KEY` uses an approved billing-enabled Google Cloud project
under the paid-service data terms. Verify the model, the hosted rate-limit
RPC and the cost allowance, and run an authorized fictional-provider test.
Shell v421 is local. This checkpoint makes no production changes.

## Verify findings against the selected PDF

The agent can open a cited page directly in the existing PDF viewer. The
control appears only for a valid page within the server's checked page
count. The original PDF remains available as a complete download. Closing
the viewer restores focus to the cited-page button. Replacing the file or
changing accounts clears the contract preview and releases its local
object URL. Opening a page uses the selected local file and makes no
additional model request.

42 focused tests passed, including the viewer's page URL, fallback,
download target and cleanup. Offline Chrome at 390px and 1280px verified
cited-page navigation, focus return, file replacement and account cleanup
using a five-page fictional PDF and mocked Gemini. Shell v422 is local
and the existing production activation gate still applies.

## Isolated candidate on current production

Ported the review and cited-page controls onto `b4a863b8`, the same
revision running the incoming-offer worksheet. Adapted the account
cleanup hook to the production shell, now v198 on this candidate.
51 focused tests passed. Phone and desktop Chrome verified the opt-in
form, linked PDF page, empty result on account change, focus return,
and file replacement using fictional inputs and intercepted requests.

Read-only Vercel variable metadata confirms a sensitive `GEMINI_API_KEY`
and `GEMINI_MODEL` are configured for production. The activation flag is
absent. No key or model value was fetched. The production Supabase
catalog confirms the existing rate-limit RPC is executable by
`service_role` and denied to anonymous and authenticated browser roles.
The RPC was not invoked. There is no schema change.

The key's Google Cloud project and its approved data terms and spend
allowance remain unverified. A simulated review verified application
handling, but a fictional PDF has not been sent through the real
configured provider. No hosted change or new charge was initiated.

## PDF preview regression

The cited-page viewer now opens the validated bytes with the PDF media type,
including when the browser labels the original file as generic binary data.
The existing prepared-document viewer uses the full PDF URL, and the cited-page
viewer adds a page fragment. Runtime tests check both URLs and confirm neither
iframe adds a sandbox attribute. The previous source-text assertion
was removed after it failed on the new URL variable while the behavior passed.

Local Chrome with a fictional PDF and intercepted Gemini requests passed at
390px and 1280px. It verified PDF media type, original download size, cited-page
navigation, focus return, file replacement, and account changes.

## November 25 production-base integration

Ported the candidate onto verified production `5d1567fa3` and kept the
current shared viewer's keyboard focus and inert background. The upload
review uses the pinned Gemini 3.1 Flash-Lite model and minimal thinking.
The existing structured offer review retains its model configuration.
Google documents inline PDF input for this model and lists standard paid
prices of $0.25 per million input tokens and $1.50 per million output
tokens. The app still makes one ungrounded call per review and limits input
to 2 MB and 25 pages and output to 1,600 tokens. The selection UI describes
Google's processing and possible limited logging. The activation condition
remains off by default.

Read-only production catalog inspection confirmed the existing
`hof_consume_ai_offer_review_rate_limit(text, integer)` RPC is executable by
`service_role` and denied to browser and anonymous roles. No allowance was
consumed. Forty-three focused Python tests and eleven Node tests passed.
Offline Chrome at 390px and 1280px verified consent before upload,
readable findings, literal model text, PDF page targeting, keyboard focus
return, and account cleanup using a fictional three-page PDF. No paid
account settings or provider behavior were exercised.

Before activation, confirm the existing key's project has approved active
billing and data handling, verify spend headroom, and run one authorized
fictional end-to-end review. No customer PDF was transmitted and no
deployment was made.

- [Google Gemini 3.1 Flash-Lite model](https://ai.google.dev/gemini-api/docs/models/gemini-3.1-flash-lite)
- [Google Gemini API standard pricing](https://ai.google.dev/gemini-api/docs/pricing#gemini-3.1-flash-lite)
- [Google Gemini API paid terms](https://ai.google.dev/gemini-api/terms#data-use-paid)

## November 25 evening integration

Integrated production `be97061aa34181b10971724d7a1693c22e56c662` by normal
merge. The existing offer review retains the deployed Gemini continuity,
response validation and provider-error privacy fixes. The owner buyer QA
comparison remains present. The new upload-review shell is v238, distinct
from the deployed v237 shell, so installed clients can receive the feature
when released.

The new ordinary-offer request fixture needed its request path after adding
the upload route. The initial focused run had four fixture errors. Supplying
the ordinary endpoint path corrected the fixture, and all 38 focused tests
passed across uploaded review, existing offer review, cost control, source
accuracy, shared PDF preview and buyer QA boundary. Both offline cache tests
passed. Offline Chrome at 390px and 1280px verified consent, literal findings,
cited pages, keyboard return and account cleanup with intercepted requests.
Release preflight passed against the production base. No layout changed.

This checkpoint remains local. Provider account data terms, spend allowance
and one fictional provider review remain unverified. No provider request,
activation, account setting change or deployment was made.

## November 28 current-production integration

Merged verified production d3b863fb4fd2f5ca96fbd86ca846bc4b6e6b5217 into
the existing disabled review candidate. The only conflict was the public-shell
version marker; candidate v242 follows deployed v241. The index merged cleanly,
retaining co-buyer search, seller listing access, browser onboarding, corrected
acquisition units and the protected buyer QA/readback behavior. Relative to
current production, the application changes remain scoped to uploaded review
and its shared PDF page-link support. There is no new dependency or migration.

95 focused tests passed in 1.566 seconds with two explicit private TXR-1101
source skips. Coverage includes upload review, existing offer review, request
limits, source accuracy, shared PDF preview, buyer QA boundary, released admin
card rendering, co-buyer API search and seller API behavior. The two skipped
seller source tests are unchanged from production; no new source verification
is claimed. The actual-card runtime tests preserve released event units.

The existing review limits remain 2 MB, 25 pages, one Gemini call and 1,600
output tokens, with separate per-user/shared rate-limit scopes. Hosted limit
state was not consumed or changed. The activation flag remains absent/off by
default, and no account, key or billing setting changed. Model/transport,
consent text, review UI and response schema were not redesigned in this merge.

The shared PDF-preview and offline-shell Node checks passed. The real-browser
visual review remains the November 25 evidence; no fresh integrated browser
review is claimed while the owner has the Expo authentication handoff. No
browser interaction was attempted during that handoff. Full final-candidate
regression, approved provider configuration/budget, a fictional end-to-end
provider run and normal release gates remain required before activation.
No paid call, customer PDF transmission, build, preview or deployment occurred.
