"""Owner-scoped lease drafts through real HTTP handlers; no external traffic."""
from contextlib import ExitStack
from copy import deepcopy
import json
import unittest
from unittest.mock import patch

import httpx
from tests import test_txr1101_api as sale_tests

api, Store, REAL_CLIENT = sale_tests.api, sale_tests.Store, sale_tests.REAL_CLIENT
USER, SOURCE_ID, AGREEMENT_ID = sale_tests.USER, sale_tests.SOURCE_ID, sale_tests.AGREEMENT_ID
from tests.test_txr_1102 import sample


def payload(**changes):
    answers=sample(**changes)
    return {'action':'create_txr_1102_draft','formCode':'TXR-1102',
            'formSourceId':SOURCE_ID,'clientNames':answers.pop('client_names'),'agreementData':answers}


class Txr1102DraftApiTests(unittest.TestCase):
    post=sale_tests.Txr1101ApiTests.post
    get=sale_tests.Txr1101ApiTests.get

    def setUp(self):
        self.store=Store()
        self.store.source.update(form_code='TXR-1102',source_revision='01-05-26',storage_path='source-host/1102.pdf')
        self.stack=ExitStack();self.addCleanup(self.stack.close)
        self.stack.enter_context(patch.object(api,'SUPABASE_URL','https://fixture.supabase.test'))
        self.stack.enter_context(patch.object(api,'SUPABASE_SERVICE_ROLE_KEY','fixture-service-key'))
        transport=httpx.MockTransport(self.store.handle)
        self.stack.enter_context(patch.object(api.httpx,'AsyncClient',side_effect=lambda *a,**kw:REAL_CLIENT(*a,transport=transport,**kw)))

    def create(self,**changes):
        status,result=self.post(payload(**changes));self.assertEqual(status,201,result)
        return result['agreement']

    def update_body(self,**changes):
        return {**payload(**changes),'action':'update_txr_1102_draft','agreementId':AGREEMENT_ID,
                'updatedAt':self.store.record['updated_at']}

    def tearDown(self):
        self.assertEqual(self.store.provider_creates,0)
        self.assertEqual(self.store.provider_sends,0)
        self.assertFalse(any(r.url.host=='www.signwell.com' for r in self.store.requests))

    def test_independent_agent_can_save_normalized_lease_terms_without_a_brokerage_seat(self):
        row=self.create(client_names=['  QA Landlord  '],built_before_1978='unanswered',addenda=[])
        self.assertEqual(row['form_code'],'TXR-1102')
        self.assertEqual(row['agent_user_id'],USER['id'])
        self.assertEqual(row['brokerage_id'],'source-host-only')
        self.assertEqual(row['client_names'],['QA Landlord'])
        self.assertEqual(row['agreement_data']['listing_price'],'2500.00')
        self.assertEqual(row['agreement_data']['addenda'],['B','C'])
        self.assertEqual(row['agreement_data']['signing_map_revision'],api.TXR_SIGNING_MAP_REVISIONS['TXR-1102'])
        self.assertFalse(any('hof_brokerage_members' in r.url.path for r in self.store.requests))

    def test_server_owned_identity_and_map_cannot_be_selected_in_answers(self):
        for key,value in [('client_names',['Other person']),('_for_signing',True),('signing_map_revision','forged')]:
            body=payload();body['agreementData'][key]=value
            with self.subTest(key=key):self.assertEqual(self.post(body)[0],400)
        self.assertIsNone(self.store.record)

    def test_rejects_unapproved_unattested_wrong_form_and_invalid_sources(self):
        for field,value in [('status','pending'),('authorization_attested',False),('form_code','TXR-1101')]:
            old=deepcopy(self.store.source);self.store.source[field]=value
            with self.subTest(field=field):self.assertEqual(self.post(payload())[0],400)
            self.store.source=old
        for key,value in [('formCode','TXR-1101'),('formSourceId','bad-id')]:
            body=payload();body[key]=value
            with self.subTest(key=key):self.assertEqual(self.post(body)[0],400)
        self.assertIsNone(self.store.record)

    def test_rejects_missing_auth_and_invalid_lease_terms_before_a_write(self):
        self.assertEqual(self.post(payload(),token='bad')[0],401)
        for changes in [dict(listing_price='0'),dict(lease_min_months='24',lease_max_months='12'),dict(term_end='2026-01-01')]:
            with self.subTest(changes=changes):self.assertEqual(self.post(payload(**changes))[0],400)
        self.assertIsNone(self.store.record)

    def test_empty_or_wrong_owner_create_readback_requires_refresh(self):
        for flag in ['empty_create','wrong_owner_create']:
            setattr(self.store,flag,True)
            status,result=self.post(payload());self.assertEqual(status,409,result)
            self.assertTrue(result['refreshRequired']);setattr(self.store,flag,False)

    def test_saved_answers_reopen_without_server_delivery_metadata(self):
        row=self.create();self.store.record['agreement_data']['client_emails']=['not-an-answer@example.test']
        self.store.record['agreement_data']['broker_signer']={'name':'Stored signing contact'}
        status,result=self.get('/api/admin-dashboard?scope=txr1102_draft&agreement_id='+AGREEMENT_ID)
        self.assertEqual(status,200,result)
        self.assertEqual(result['agreement']['client_names'],row['client_names'])
        self.assertNotIn('client_emails',result['agreement']['agreement_data'])
        self.assertNotIn('signing_map_revision',result['agreement']['agreement_data'])
        self.assertEqual(self.get('/api/admin-dashboard?scope=txr1102_draft&agreement_id='+AGREEMENT_ID,token='other-token')[0],404)
        self.assertEqual(self.get('/api/admin-dashboard?scope=txr1102_draft&agreement_id=invalid')[0],400)
        self.store.record['signwell_document_id']='retained-provider-document'
        self.assertEqual(self.get('/api/admin-dashboard?scope=txr1102_draft&agreement_id='+AGREEMENT_ID)[0],404)

    def test_edit_preserves_actor_and_checks_the_current_saved_version(self):
        self.create()
        status,result=self.post(self.update_body(listing_price='2800'))
        self.assertEqual(status,200,result)
        self.assertEqual(result['agreement']['agreement_data']['listing_price'],'2800')
        self.assertEqual(result['agreement']['agent_user_id'],USER['id'])
        self.assertEqual(self.post(self.update_body(),token='other-token')[0],403)
        body=self.update_body();body['updatedAt']='old-version'
        self.assertEqual(self.post(body)[0],400)
        self.store.record['signwell_document_id']='retained-provider-document'
        self.assertEqual(self.post(self.update_body())[0],403)

    def test_failed_draft_with_a_reserved_send_cannot_lose_its_delivery_journal(self):
        self.create();self.store.record['status']='failed'
        self.store.record['agreement_data'][api.signwell_delivery.JOURNAL_KEY]={'phase':'unconfirmed'}
        before=deepcopy(self.store.record)
        self.assertEqual(self.post(self.update_body(listing_price='2800'))[0],403)
        self.assertEqual(self.store.record,before)

    def test_save_race_empty_success_and_equivalent_timestamp_format(self):
        for flag in ['race_update','empty_update']:
            self.create();setattr(self.store,flag,True)
            status,result=self.post(self.update_body(listing_price='2800'))
            self.assertEqual(status,409,result);self.assertTrue(result['refreshRequired'])
            self.assertEqual(self.store.record['agreement_data']['listing_price'],'2500.00')
            setattr(self.store,flag,False)
        self.create();self.store.normalize_timestamp=True
        status,result=self.post(self.update_body(listing_price='2800'))
        self.assertEqual(status,200,result)
        self.assertTrue(result['agreement']['updated_at'].endswith('Z'))

    def test_long_unicode_lease_details_use_only_the_bounded_listing_allowance(self):
        body=payload(special_provisions='测试 '*900)
        self.assertGreater(len(json.dumps(body).encode()),api.MAX_BODY_BYTES)
        self.assertEqual(self.post(body)[0],201)
        body['action']='unsupported_action';self.assertEqual(self.post(body)[0],400)

    def test_saving_a_lease_keeps_a_private_unsent_draft(self):
        row=self.create()
        self.assertEqual(row['status'],'draft')
        self.assertIsNone(row['signwell_document_id'])
