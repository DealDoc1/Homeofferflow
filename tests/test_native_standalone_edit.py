"""Owned same-record consumer edits through the actual handler and shared parsers."""
from copy import deepcopy
import json
import subprocess
from unittest.mock import patch
import unittest
from tests import test_native_standalone_forms as existing
from tests.test_native_standalone_forms import payload, native, NativeStore, api, ID


class NativeStandaloneEditTests(unittest.TestCase):
    setUp = existing.NativeStandaloneTests.setUp
    call = existing.NativeStandaloneTests.call
    read = existing.NativeStandaloneTests.read

    def setUp(self):
        existing.NativeStandaloneTests.setUp(self)
        self.reserved = False
        original = api._get
        async def get(path):
            if path.startswith('hof_signing_source_reservations?'):
                if self.reserved is None:
                    raise RuntimeError('Reservation schema missing')
                return [{'agreement_id': ID}] if self.reserved else []
            return await original(path)
        self.stack.enter_context(patch.object(api, '_get', side_effect=get))

    def prepare(self, code='TXR-1506'):
        self.store = NativeStore(code)
        status, result = self.call(payload(code))
        self.assertEqual(status, 201, result)
        agreement = result['agreement']
        return agreement, {'action': 'update_native_standalone_draft', 'nativeStandaloneDraftVersion': 1,
            'agreementId': ID, 'expectedVersion': agreement['version'], 'clientNames': agreement['clientNames'],
            'answers': deepcopy(agreement['answers'])}

    def writes(self):
        return [r for r in self.store.requests if r.method == 'PATCH']

    def test_all_eleven_forms_update_same_owned_id_with_shared_canonical_parsers(self):
        projections = []
        for code in native.FIELDS:
            with self.subTest(code=code):
                before, request = self.prepare(code)
                self.assertTrue(before['canEdit'])
                if code == 'TXR-1506': request['answers']['additionalNotice'] = 'Updated QA notice'
                else: request['answers']['propertyAddress'] = '3 Updated Fictional QA Road'
                status, value = self.call(request)
                self.assertEqual(status, 200, value)
                saved = value['agreement']; projections.append(saved)
                self.assertEqual(saved['id'], before['id']); self.assertEqual(saved['sourceId'], before['sourceId'])
                self.assertEqual(saved['creationFingerprint'], before['creationFingerprint'])
                self.assertNotEqual(saved['version'], before['version']); self.assertEqual(self.store.inserts, 1)
                self.assertEqual(saved['answers'], request['answers'])
                guard = dict(self.writes()[0].url.params)
                self.assertEqual(guard['updated_at'], 'eq.' + before['version'])
                self.assertEqual(guard['agreement_data->_hof_signature_delivery'], 'is.null')
                self.assertEqual(guard['signwell_document_id'], 'is.null')
                self.assertEqual(self.store.provider_creates, 0); self.assertEqual(self.store.provider_sends, 0)
        # Complete native interview hydration and collection must retain all printed terms.
        script = """import fs from 'node:fs';import assert from 'node:assert/strict';
import {createSavedConsumerInterviewModel} from './mobile/src/consumer/consumer-interview-model.mjs';
import {createSavedAmendmentInterviewModel} from './mobile/src/amendment/amendment-draft-answers.mjs';
for(const agreement of JSON.parse(fs.readFileSync(0,'utf8'))){const model=(agreement.formCode==='TREC-39-11'?createSavedAmendmentInterviewModel:createSavedConsumerInterviewModel)({agreement,userId:agreement.userId});assert.equal(model.isDirty(),false);assert.deepEqual(model.collect(),{...agreement.answers,clientNames:agreement.clientNames});model.dispose();}
"""
        result = subprocess.run(['node', '--input-type=module', '-e', script], input=json.dumps(projections), text=True, capture_output=True)
        self.assertEqual(result.returncode, 0, result.stderr)

    def test_stale_version_refuses_before_write(self):
        _, request = self.prepare(); request['expectedVersion'] = '2026-12-01T12:00:00Z'
        self.assertEqual(self.call(request)[0], 409); self.assertEqual(self.writes(), [])

    def test_sent_signed_void_and_any_delivery_journal_refuse_before_write(self):
        for changes in ({'status':'sent','signwell_document_id':'qa'}, {'status':'signed','signwell_document_id':'qa'}, {'status':'void'}, {'journal':{}}, {'journal':{'phase':'unconfirmed'}}):
            _, request = self.prepare()
            if 'journal' in changes: self.store.record['agreement_data']['_hof_signature_delivery'] = changes['journal']
            else: self.store.record.update(changes)
            self.assertEqual(self.call(request)[0], 403); self.assertEqual(self.writes(), [])

    def test_package_reservation_or_missing_reservation_schema_fails_closed(self):
        for reserved, expected in ((True,403),(None,503)):
            _, request = self.prepare(); self.reserved = reserved
            self.assertEqual(self.call(request)[0], expected); self.assertEqual(self.writes(), [])

    def test_retired_changed_or_mismatched_source_refuses_before_write(self):
        for change in ({'status':'retired'}, {'source_revision':'changed'}, {'authorization_attested':False}):
            _, request = self.prepare(); self.store.source.update(change)
            self.assertEqual(self.call(request)[0], 400); self.assertEqual(self.writes(), [])

    def test_caller_cannot_replace_source_identity_signing_state_or_owner(self):
        for extra in ({'formCode':'TXR-1508'}, {'formSourceId':'bad'}, {'status':'draft'}, {'agent_user_id':'other'}, {'requestId':'bad'}):
            _, request = self.prepare(); request.update(extra)
            self.assertEqual(self.call(request)[0], 400); self.assertEqual(self.writes(), [])

    def test_foreign_or_missing_document_is_not_editable(self):
        _, request = self.prepare(); self.store.record['agent_user_id'] = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'
        self.assertEqual(self.call(request)[0], 403); self.assertEqual(self.writes(), [])

    def test_false_acknowledgement_or_unknown_answer_refuses_without_write(self):
        for changes in ({'noticeAcknowledgment':False},{'unknown':'bad'}):
            _, request = self.prepare(); request['answers'].update(changes)
            self.assertEqual(self.call(request)[0], 400); self.assertEqual(self.writes(), [])

    def test_version_race_or_untrusted_readback_is_unconfirmed_and_never_retries(self):
        for result in ([], None, [{'id':'wrong'}]):
            _, request = self.prepare()
            with patch.object(api, '_native_standalone_update_rows', return_value=result) as write:
                self.assertEqual(self.call(request)[0], 503); self.assertEqual(write.call_count, 1)
            self.assertEqual(self.store.inserts, 1)
