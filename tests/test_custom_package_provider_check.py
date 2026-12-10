"""Fixed operator command: no real provider, keys, URLs or customer documents."""
import asyncio
from copy import deepcopy
import hashlib
import json
from types import SimpleNamespace
import unittest
import tempfile
from pathlib import Path
from unittest.mock import patch
from scripts.qa import custom_package_provider_check as qa

DOC = '11111111-1111-4111-8111-111111111111'


def payload():
    return {'test_mode': True, 'draft': True, 'apply_signing_order': False, 'reminders': False,
        'name': 'QA ONLY - source fixture', 'metadata': {'qa_kind': 'fixed'},
        'files': [{'name': 'Agreement.pdf', 'file_base64': 'Zml4dHVyZQ=='},
                  {'name': 'Notice.pdf', 'file_base64': 'Zml4dHVyZQ=='}],
        'fields': [[{'api_id': 'agreement', 'type': 'signature', 'page': 2, 'x': 20, 'y': 30,
                     'width': 100, 'height': 24, 'recipient_id': '1', 'required': True}],
                   [{'api_id': 'notice', 'type': 'signature', 'page': 6, 'x': 20, 'y': 30,
                     'width': 100, 'height': 24, 'recipient_id': 'associate', 'required': True}]],
        'recipients': [{'id': '1', 'name': 'QA Buyer One', 'email': 'andrewchri@gmail.com'},
                       {'id': 'associate', 'name': 'QA Professional', 'email': 'brewbqinfo@gmail.com'}]}


class Client:
    def __init__(self, expected):
        self.expected = expected; self.requests = []; self.before_post = None; self.fail = None
        self.document = {**deepcopy(expected), 'id': DOC, 'status': 'draft'}
    async def get(self, url, **kwargs):
        self.requests.append(('GET', url));
        document = ({'id': qa.EXISTING_QA_ID, 'test_mode': True, 'status': 'completed'}
                    if url.endswith(qa.EXISTING_QA_ID) else self.document)
        return SimpleNamespace(status_code=200, json=lambda: deepcopy(document))
    async def post(self, url, *, headers, json, follow_redirects):
        self.requests.append(('POST', url))
        assert headers['X-TestMode-Enabled'] == 'true' and json['test_mode'] is True and follow_redirects is False
        if self.before_post: self.before_post()
        if self.fail: raise TimeoutError('PRIVATE provider detail')
        if url.endswith('/send'): self.document['status'] = 'sent'
        else: assert json['draft'] is True
        return SimpleNamespace(status_code=201, json=lambda: {'id': DOC})


class CustomPackageProviderCheckTests(unittest.TestCase):
    def setUp(self):
        self.payload = payload(); self.client = Client(self.payload); self.journal = {}; self.saved = []
    def persist(self, value):
        self.saved.append(deepcopy(value))
    def call(self, action):
        return asyncio.run(qa.operate(action, self.payload, self.journal, self.persist, self.client, 'fictional'))
    def created(self):
        self.call('create'); self.client.requests.clear(); self.saved.clear()

    def test_only_exact_reviewed_payload_can_pass_before_any_credential_use(self):
        raw = json.dumps(self.payload).encode()
        with self.assertRaises(ValueError): qa.approved_payload(raw)
        with patch.object(qa, 'PAYLOAD_SHA256', hashlib.sha256(raw).hexdigest()):
            approved = qa.approved_payload(raw)
            self.assertEqual(approved['metadata']['qa_revision'], qa.REVISION)
            self.assertNotEqual(approved['name'], self.payload['name'])
        for change in [{'test_mode': False}, {'draft': False}, {'reminders': True},
                       {'apply_signing_order': True}, {'recipients': []}, {'files': []}]:
            raw = json.dumps({**self.payload, **change}).encode()
            with patch.object(qa, 'PAYLOAD_SHA256', hashlib.sha256(raw).hexdigest()), self.assertRaises(ValueError):
                qa.approved_payload(raw)

    def test_check_is_existing_identity_read_only(self):
        self.assertTrue(self.call('check')['existing_qa_confirmed'])
        self.assertEqual(self.saved, []); self.assertEqual(self.journal, {})
        self.assertEqual(len(self.client.requests), 1); self.assertEqual(self.client.requests[0][0], 'GET')

    def test_create_journals_before_network_and_cannot_create_again(self):
        self.client.before_post = lambda: self.assertTrue(self.saved[-1]['create_attempted'])
        self.assertEqual(self.call('create')['document_id'], DOC)
        requests = len(self.client.requests)
        with self.assertRaises(ValueError): self.call('create')
        self.assertEqual(len(self.client.requests), requests)
        self.assertEqual(self.journal['document_id'], DOC)

    def test_uncertain_create_stays_reserved_without_a_replay(self):
        self.client.fail = True
        with self.assertRaises(TimeoutError): self.call('create')
        self.assertTrue(self.journal['create_attempted']); self.assertNotIn('document_id', self.journal)
        with self.assertRaises(ValueError): self.call('create')
        self.assertEqual(sum(method == 'POST' for method, _ in self.client.requests), 1)

    def test_exact_multifile_readback_is_read_only(self):
        self.created(); result = self.call('inspect')
        self.assertTrue(result['exact_multifile_plan_matches']); self.assertEqual(self.saved, [])
        self.assertEqual([method for method, _ in self.client.requests], ['GET'])

    def test_wrong_file_group_refuses_send_even_when_flattened_fields_are_unchanged(self):
        self.created(); self.client.document['fields'].reverse()
        with self.assertRaises(ValueError): self.call('send')
        self.assertEqual([method for method, _ in self.client.requests], ['GET'])
        self.assertFalse(self.journal['send_attempted']); self.assertEqual(self.journal['document_id'], DOC)

    def test_send_is_journaled_once_and_confirmed_from_the_same_provider_identity(self):
        self.created(); self.client.before_post = lambda: self.assertTrue(self.saved[-1]['send_attempted'])
        self.assertTrue(self.call('send')['delivery_confirmed'])
        self.assertEqual([method for method, _ in self.client.requests], ['GET', 'POST', 'GET'])
        with self.assertRaises(ValueError): self.call('send')
        self.assertEqual(sum(method == 'POST' for method, _ in self.client.requests), 1)

    def test_uncertain_send_cannot_send_again(self):
        self.created(); self.client.fail = True
        with self.assertRaises(TimeoutError): self.call('send')
        self.assertTrue(self.journal['send_attempted'])
        with self.assertRaises(ValueError): self.call('send')
        self.assertEqual(sum(method == 'POST' for method, _ in self.client.requests), 1)

    def test_live_mode_metadata_or_required_field_change_blocks_sending(self):
        for mutate in [lambda d:d.update(test_mode=False), lambda d:d.update(metadata={'wrong':'value'}),
                       lambda d:d['fields'][0][0].update(required=False), lambda d:d.update(apply_signing_order=True)]:
            self.setUp(); self.created(); mutate(self.client.document)
            with self.assertRaises(ValueError): self.call('send')
            self.assertFalse(self.journal['send_attempted'])
            self.assertFalse(any(method == 'POST' for method, _ in self.client.requests))


class PrivateJournalTests(unittest.TestCase):
    def test_atomic_journal_is_private_readable_and_replaces_only_its_own_file(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / 'provider-attempt-v1.json'
            qa.persist_journal(path, {'create_attempted': True})
            self.assertEqual(json.loads(path.read_text()), {'create_attempted': True})
            self.assertEqual(path.stat().st_mode & 0o777, 0o600)
            qa.persist_journal(path, {'create_attempted': True, 'document_id': DOC})
            self.assertEqual(json.loads(path.read_text())['document_id'], DOC)
            self.assertFalse(path.with_suffix('.pending').exists())

    def test_linked_journal_cannot_overwrite_another_local_file(self):
        with tempfile.TemporaryDirectory() as directory:
            target = Path(directory) / 'unrelated.json'; target.write_text('keep')
            path = Path(directory) / 'provider-attempt-v1.json'; path.symlink_to(target)
            with self.assertRaises(ValueError): qa.persist_journal(path, {'create_attempted': True})
            self.assertEqual(target.read_text(), 'keep')
