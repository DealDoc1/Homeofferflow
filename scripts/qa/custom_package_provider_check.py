"""Fixed nonbinding multi-file QA. No credential values or provider URLs in output.

The approved artifact lives outside Git. Create and send each have durable,
one-attempt journals; uncertain responses must be inspected, never replayed.
Use only an existing credential supplied through the process environment.
"""
import argparse
import asyncio
from copy import deepcopy
from datetime import datetime, timezone
import fcntl
import hashlib
import json
import os
from pathlib import Path
import uuid

import httpx
from lib.signwell_controls import controls_match
from lib.signwell_qa_readback import required_flags_match
from lib.signwell_qa_transport import create_qa_document, send_verified_qa_draft
from lib.signwell_request import document_matches_signing_request, send_options

PAYLOAD_SHA256 = '8b53e941c5cef4ee222019e2252a71d8ea56144b7815c6c736afe15c7b99dd7d'
EXISTING_QA_ID = 'fdaf5aae-6ddd-48af-a76d-d1dc0e2d4136'
ORIGIN = 'https://www.signwell.com/api/v1/documents'
REVISION = 'custom-package-separate-source-2026-12-10-v1'


def approved_payload(raw):
    if hashlib.sha256(raw).hexdigest() != PAYLOAD_SHA256:
        raise ValueError('Use the exact reviewed private QA artifact.')
    payload = json.loads(raw)
    if (payload.get('test_mode') is not True or payload.get('draft') is not True
            or payload.get('apply_signing_order') is not False or payload.get('reminders') is not False
            or len(payload.get('files', [])) != 2 or len(payload.get('fields', [])) != 2
            or {r.get('email') for r in payload.get('recipients', [])}
            != {'andrewchri@gmail.com', 'brewbqinfo@gmail.com'}):
        raise ValueError('Only the fixed nonbinding two-inbox QA plan is allowed.')
    payload = deepcopy(payload)
    payload['name'] = 'QA ONLY - separate buyer agreement and notice - ' + REVISION
    payload['metadata']['qa_revision'] = REVISION
    payload['metadata']['qa_payload_sha256'] = PAYLOAD_SHA256
    return payload


def draft_matches(document, payload, document_id):
    return (isinstance(document, dict) and document.get('id') == document_id
            and document.get('test_mode') is True and document.get('apply_signing_order') is False
            and document.get('name') == payload['name']
            and isinstance(document.get('metadata'), dict)
            and all(document['metadata'].get(k) == v for k, v in payload['metadata'].items())
            and document_matches_signing_request(document, payload['fields'], payload['recipients'])
            and required_flags_match(document, payload['fields'])
            and controls_match(document, payload['fields'], payload.get('checkbox_groups', []),
                               payload.get('conditional_rules', [])))


def safe_status(document):
    status = str(document.get('status') or '').strip().lower()
    return status if status in {'draft', 'created', 'pending', 'sent', 'shared', 'viewed',
        'in_progress', 'partially_signed', 'completed', 'expired', 'declined', 'canceled'} else 'unknown'


async def operate(action, payload, journal, persist, client, key):
    async def read(document_id):
        document_id = str(uuid.UUID(document_id))
        result = await client.get(ORIGIN + '/' + document_id,
            headers={'X-Api-Key': key, 'Accept': 'application/json'}, follow_redirects=False)
        if result.status_code != 200:
            raise RuntimeError('The QA document could not be read. Nothing was retried.')
        return result.json()

    # Prove that the existing connection can read this account's already
    # completed test, before any new draft can be created.
    if action == 'check':
        document = await read(EXISTING_QA_ID)
        return {'existing_qa_confirmed': document.get('id') == EXISTING_QA_ID
            and document.get('test_mode') is True and safe_status(document) == 'completed',
            'new_document_requests': 0, 'send_requests': 0}
    if action == 'create':
        if journal:
            raise ValueError('A QA attempt is already reserved. Inspect it; do not create another.')
        account = await read(EXISTING_QA_ID)
        if account.get('id') != EXISTING_QA_ID or account.get('test_mode') is not True or safe_status(account) != 'completed':
            raise ValueError('The existing QA account could not be confirmed.')
        journal.update(revision=REVISION, payload_sha256=PAYLOAD_SHA256, create_attempted=True,
                       send_attempted=False, started_at=datetime.now(timezone.utc).isoformat())
        persist(journal)  # Durable before the provider request, including uncertain failures.
        response = await create_qa_document(client, api_key=key, payload=payload)
        journal['create_http_status'] = response.status_code
        if response.status_code in {200, 201}:
            try:
                journal['document_id'] = str(uuid.UUID(response.json()['id']))
            except (KeyError, TypeError, ValueError):
                pass
        persist(journal)
        if not journal.get('document_id'):
            raise RuntimeError('Draft creation is unconfirmed. Inspect the reserved attempt; do not retry.')
        return {'document_id': journal['document_id'], 'draft_created': True, 'send_requests': 0}
    if (journal.get('revision') != REVISION or journal.get('payload_sha256') != PAYLOAD_SHA256
            or not journal.get('document_id')):
        raise ValueError('Use the existing reserved QA identity. Nothing was sent.')
    document = await read(journal['document_id'])
    matched = draft_matches(document, payload, journal['document_id'])
    report = {'document_id': journal['document_id'], 'status': safe_status(document),
              'exact_multifile_plan_matches': bool(matched), 'send_attempted': journal.get('send_attempted') is True}
    if action == 'inspect':
        return report
    if action != 'send' or journal.get('send_attempted') or not matched or report['status'] not in {'draft', 'created'}:
        raise ValueError('This exact QA draft is not eligible for a first send. Inspect it; nothing was retried.')
    journal['send_attempted'] = True
    persist(journal)
    response = await send_verified_qa_draft(client, journal['document_id'], api_key=key, payload=send_options(payload))
    journal['send_http_status'] = response.status_code
    persist(journal)
    # Always read the same ID; an accepted HTTP result alone is not delivery proof.
    latest = await read(journal['document_id'])
    return {**report, 'status': safe_status(latest), 'send_attempted': True,
            'delivery_confirmed': latest.get('id') == journal['document_id'] and latest.get('test_mode') is True
                and safe_status(latest) in {'sent', 'shared', 'viewed', 'pending', 'in_progress', 'partially_signed', 'completed'}}


def persist_journal(path, value):
    temporary = path.with_suffix('.pending')
    if path.is_symlink() or temporary.is_symlink():
        raise ValueError('Use the private QA journal, not a linked file.')
    with temporary.open('w') as stream:
        os.chmod(temporary, 0o600)
        json.dump(value, stream, sort_keys=True, indent=2)
        stream.flush(); os.fsync(stream.fileno())
    temporary.replace(path)
    directory_fd = os.open(path.parent, os.O_RDONLY)
    try:
        os.fsync(directory_fd)
    finally:
        os.close(directory_fd)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--action', choices=['check', 'create', 'inspect', 'send'], required=True)
    parser.add_argument('--artifact-directory', type=Path, required=True)
    args = parser.parse_args()
    directory = args.artifact_directory.resolve(strict=True)
    if any((p / '.git').exists() for p in [directory, *directory.parents]):
        raise ValueError('Use the private reviewed artifact directory outside Git.')
    if directory.stat().st_mode & 0o077:
        raise ValueError('Use a private QA directory with owner-only permissions.')
    payload = approved_payload((directory / 'provider-draft-payload.json').read_bytes())
    key = os.environ.get('SIGNWELL_API_KEY', '').strip()
    if not key:
        raise ValueError('Existing signing credential is unavailable; no provider request was made.')
    journal_path = directory / 'provider-attempt-v1.json'
    with (directory / 'provider-attempt-v1.lock').open('a') as lock:
        os.chmod(lock.name, 0o600)
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        journal = json.loads(journal_path.read_text()) if journal_path.exists() else {}
        def persist(value):
            persist_journal(journal_path, value)
        async def run():
            async with httpx.AsyncClient(timeout=30) as client:
                return await operate(args.action, payload, journal, persist, client, key)
        print(json.dumps(asyncio.run(run()), sort_keys=True))


if __name__ == '__main__':
    try:
        main()
    except (ValueError, RuntimeError) as exc:
        # Only this script's fixed messages; HTTP/client errors use class only.
        print(str(exc) if type(exc) in {ValueError, RuntimeError} else 'QA could not be confirmed.')
        raise SystemExit(1)
    except Exception as exc:
        print('QA stopped safely: ' + type(exc).__name__ + '. Inspect the journal before continuing.')
        raise SystemExit(1)
