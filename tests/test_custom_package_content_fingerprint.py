"""A retry must match the saved terms and source, not just signer coordinates."""
from copy import deepcopy
import unittest

from lib.agent_document_package import document_content_fingerprint
from lib.signwell_delivery import request_fingerprint


class CustomPackageContentFingerprintTests(unittest.TestCase):
    def fixture(self):
        return {'id': 'saved-form', 'form_code': 'TXR-1507', 'form_source_id': 'source',
                'source_revision': 'revision', 'client_names': ['QA Client'],
                'agreement_data': {'purchase_percentage': '3', 'term_end': '2026-12-31',
                                   'document_package': {'documents': [{'additional_notice': 'QA terms'}]}}}

    def test_changed_terms_or_appended_notice_change_identity_with_identical_signer_map(self):
        original = self.fixture()
        fingerprint = document_content_fingerprint(original, {})
        for changed in ('compensation', 'term', 'notice'):
            row = deepcopy(original)
            if changed == 'compensation': row['agreement_data']['purchase_percentage'] = '2'
            if changed == 'term': row['agreement_data']['term_end'] = '2027-01-31'
            if changed == 'notice': row['agreement_data']['document_package']['documents'][0]['additional_notice'] = 'Changed terms'
            with self.subTest(changed=changed):
                new = document_content_fingerprint(row, {})
                self.assertNotEqual(new, fingerprint)
                payload = {'fields': [[{'api_id': 'same_signature'}]], 'recipients': [{'id': '1'}],
                           'metadata': {'document_content_fingerprints': [fingerprint]}}
                retry = {**payload, 'metadata': {'document_content_fingerprints': [new]}}
                self.assertNotEqual(request_fingerprint(payload, {}), request_fingerprint(retry, {}))

    def test_source_profile_or_iabs_rendering_changes_cannot_reuse_a_request(self):
        original = self.fixture()
        context = {'source_sha256': 'original', 'profile': {'name': 'QA Associate'},
                   'representation_package': {'iabs_sha256': 'original-iabs'}}
        first = document_content_fingerprint(original, context)
        for changed in ('source', 'profile', 'iabs'):
            other = deepcopy(context)
            if changed == 'source': other['source_sha256'] = 'changed-source'
            if changed == 'profile': other['profile']['name'] = 'Different Associate'
            if changed == 'iabs': other['representation_package']['iabs_sha256'] = 'changed-iabs'
            with self.subTest(changed=changed):
                self.assertNotEqual(first, document_content_fingerprint(original, other))

    def test_delivery_bookkeeping_and_row_versions_do_not_change_content_identity(self):
        original = self.fixture()
        changed = deepcopy(original)
        changed.update(version=9, status='failed', updated_at='later')
        changed['agreement_data'].update(_hof_signature_delivery={'phase': 'sending'},
                                         signwellStatus='draft', signwellDocumentId='private-id',
                                         signwellLastStatusRefresh='later')
        self.assertEqual(document_content_fingerprint(original, {}),
                         document_content_fingerprint(changed, {}))
        self.assertEqual(len(document_content_fingerprint(original, {})), 64)
