# HomeOfferFlow mobile-app product brief

## Current position and owner requirement (December 8, 2026)

Owner TestFlight0.1.0(4) is available for internal device testing; there is no
public native-store launch. Owner now requires the native app to work like the
website without browser handoffs. This supersedes the earlier companion-only
scope and permission to open the website's interview as the final experience.
Acceptance must cover every workflow below on both iOS and Android devices.

## Product goal

Provide the complete existing agent workflow inside iOS and Android:

- sign in and use the same authenticated agent workspace and private records;
- create, save, resume, duplicate and fully edit buyer-offer interviews;
- complete representation, listing and custom document packages in the app;
- preserve Google address completion and every supported conditional question;
- review documents, collect simultaneous signatures, track delivery/status,
  and print/share completed transaction documents without a website handoff;
- manage private IABS and account/profile information under existing ownership;
- reuse shared business rules and server document/signing services, with no
  browser wrapper or alternate legal-document logic.

## Explicit non-goals for the first native release

- no new buyer, seller, or broker data access;
- no local caching of complete offer packets or private source PDFs by default;
- no native legal-form implementation separate from the approved web workflow;
- no separate form-access system: released shared Texas forms remain available
  to every signed-in agent, without a brokerage seat or per-agent attestation;
- no bypass of existing subscription entitlements, private-record ownership,
  or completed-signature quality checks;
- no platform-admin or broker-wide buyer-sensitive data in an agent app.

## Architecture direction

1. Reuse Supabase Auth and the existing server/API authorization model. The
   native client must never contain a service-role key.
2. Reuse the existing RLS-protected tables and server endpoints rather than
   duplicating offer, brokerage, IABS, or signing state in a new database.
3. Use short-lived sessions with refresh-token protection supplied by the
   platform's secure credential storage. Sign out must clear local session
   material and any cached non-sensitive metadata.
4. Treat push tokens as user-owned records with revocation and device metadata;
   notifications contain status summaries, not buyer names, addresses, offer
   terms, or document contents.
5. Keep document rendering and signing orchestration server-side. The app may
   open a controlled review/signing surface but must not invent fields or
   create an alternate signer plan.

## Delivery phases

### Phase 0 — PWA hardening

- verify mobile breakpoints, install metadata, safe-area behavior, and upload/
  download behavior on current iOS and Android browsers;
- complete brokerage-admin, billing, and golden-packet regression coverage;
- define the mobile threat model and data-retention policy.

### Phase 1 — Authenticated shell

- build a thin agent-first shell using the existing auth and API contracts;
- support sign-in, profile, offer list, and signing-status read-only views;
- add device/session revocation and crash-safe logout QA.

### Phase 2 — Field workflow

- add draft creation, resume, duplication, and bounded document review;
- preserve web/API parity and run the existing rendered-PDF golden suite;
- test poor connectivity without silently submitting stale terms;
- preserve the selected transaction path during session restoration, and keep
  keyboard focus within each interview question with a clear return path.

### Phase 3 — Notifications and store release

- add opt-in push notifications for signing/status events;
- verify notification redaction and per-user/brokerage authorization;
- complete iOS/Android device QA, accessibility QA, privacy review, and store
  release checklists.

## Release gates

Run `npm run verify:bundles` from `mobile/` to compile both production native
bundles locally before an EAS build. This uses the installed Expo CLI in
offline mode and writes rebuildable output to an OS temporary directory. It
does not link an account, create a signed build or upload anything. Then run
the existing build preflight; project setup and device gates still apply.

The app cannot be promoted until the web suite remains green, Supabase RLS is
verified for every mobile-read table, notification payloads are redacted,
offline behavior is documented, and mobile UI plus offer/signature regressions
are tested on representative iOS and Android devices. Legal-form releases
retain their separate private-source, signer-plan, rendered-PDF, completed-
signature, and HomeOfferFlow release-authority gates.
