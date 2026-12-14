import asyncio
from copy import deepcopy
import importlib.util
from pathlib import Path
import unittest
from unittest.mock import patch, AsyncMock
from urllib.parse import parse_qs
from lib import standalone_draft_request as identity

ROOT=Path(__file__).resolve().parents[1]
SPEC=importlib.util.spec_from_file_location('representation_request_api',ROOT/'api/admin-dashboard.py')
API=importlib.util.module_from_spec(SPEC);SPEC.loader.exec_module(API)
USER='11111111-1111-4111-8111-111111111111'
SOURCE='22222222-2222-4222-8222-222222222222'
REQUEST='33333333-3333-4333-8333-333333333333'

def payload():
    return {'formCode':'TXR-1507','formSourceId':SOURCE,'clientNames':['QA Buyer 李'],
            'marketArea':'North Texas','termStart':'2026-12-08','termEnd':'2027-01-08',
            'serviceLevel':'full_services','intermediary':'authorized','signerPlan':'clients_and_associate',
            'compensation':{'purchasePercentage':'2.5'},'requestId':REQUEST}

class Response:
    def __init__(self,status,rows):self.status_code=status;self.rows=rows
    def json(self):return deepcopy(self.rows)

class RepresentationDraftRequestTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.rows={};self.posts=[];self.queries=[];self.source_active=True;self.race=False;self.readers=0;self.barrier=asyncio.Event()
        async def get(query):
            self.queries.append(query)
            if query.startswith('hof_brokerage_form_sources?'):
                return [{'id':SOURCE,'brokerage_id':'source-host','source_revision':'2026-06-15'}] if self.source_active else []
            self.assertTrue(query.startswith('hof_standalone_agreements?'))
            params=parse_qs(query.split('?',1)[1]);self.assertIn('agent_user_id',params)
            if self.race and self.readers<2:
                self.readers+=1
                if self.readers==2:self.barrier.set()
                await self.barrier.wait();return []
            row=self.rows.get(params['id'][0][3:])
            return [deepcopy(row)] if row and row['agent_user_id']==params['agent_user_id'][0][3:] else []
        async def post(url,*,headers,json):
            self.posts.append(deepcopy(json));self.assertNotIn('merge-duplicates',headers['Prefer'])
            key=json.get('id','legacy')
            if key in self.rows:return Response(409,[])
            row={**deepcopy(json),'id':key};self.rows[key]=row
            return Response(201,[row])
        self.client=AsyncMock();self.client.post.side_effect=post;self.client.__aenter__.return_value=self.client
        self.patches=[patch.object(API,'_get',side_effect=get),patch.object(API.httpx,'AsyncClient',return_value=self.client)]
        for p in self.patches:p.start();self.addCleanup(p.stop)

    async def create(self,data=None,user=USER):
        return await API._create_txr_1507_draft({'id':user},data or payload())

    async def test_lost_response_retry_recovers_same_owned_draft_without_second_insert(self):
        first=await self.create();again=await self.create()
        self.assertEqual(first['id'],again['id']);self.assertEqual(len(self.posts),1)
        self.assertEqual(first['agreement_data']['signing_map_revision'],API.TXR_SIGNING_MAP_REVISIONS['TXR-1507'])
        self.assertEqual(first['client_names'],['QA Buyer 李'])

    async def test_changed_terms_or_client_do_not_overwrite_or_create_another_record(self):
        first=await self.create()
        for key,value in [('marketArea','Other market'),('clientNames',['Other client']),('compensation',{'purchasePercentage':'3'})]:
            data=payload();data[key]=value
            with self.subTest(key=key),self.assertRaisesRegex(ValueError,'already saved a different agreement'):
                await self.create(data)
        self.assertEqual(len(self.posts),1);self.assertEqual(self.rows[first['id']],first)

    async def test_same_request_for_different_verified_owner_creates_a_separate_owned_identity(self):
        first=await self.create();second=await self.create(user='44444444-4444-4444-8444-444444444444')
        self.assertNotEqual(first['id'],second['id']);self.assertEqual(len(self.posts),2)

    async def test_concurrent_identical_insert_conflict_reads_the_same_owned_winner(self):
        self.race=True
        first,second=await asyncio.gather(self.create(),self.create())
        self.assertEqual(first['id'],second['id']);self.assertEqual(len(self.rows),1);self.assertEqual(len(self.posts),2)

    async def test_existing_signing_state_is_returned_without_resetting_or_resending(self):
        first=await self.create();self.rows[first['id']].update(status='sent',signwell_document_id='fictional-qa')
        recovered=await self.create();self.assertEqual(recovered['status'],'sent');self.assertEqual(recovered['signwell_document_id'],'fictional-qa');self.assertEqual(len(self.posts),1)

    async def test_replay_still_requires_current_approved_source(self):
        await self.create();self.source_active=False
        with self.assertRaisesRegex(ValueError,'available TXR-1507 source'):await self.create()
        self.assertEqual(len(self.posts),1)

    async def test_invalid_request_is_rejected_before_database_access(self):
        for value in [None,'',False,123,{},'not-uuid','00000000-0000-0000-0000-000000000000']:
            data=payload();data['requestId']=value
            with self.subTest(value=value),self.assertRaises(ValueError):await self.create(data)
        self.assertEqual(self.queries,[]);self.assertEqual(self.posts,[])

    async def test_legacy_clients_keep_original_insert_shape_and_no_recovery_read(self):
        data=payload();data.pop('requestId');result=await self.create(data)
        self.assertNotIn('id',self.posts[0]);self.assertNotIn(identity.FINGERPRINT,result['agreement_data']);self.assertEqual(len(self.queries),1)

    async def test_conflicting_existing_fingerprint_or_owner_fails_closed(self):
        first=await self.create();self.rows[first['id']]['agreement_data'][identity.FINGERPRINT]='0'*64
        with self.assertRaises(ValueError):await self.create()
        self.assertEqual(len(self.posts),1)
        expected=identity.bind({'agent_user_id':USER,'form_code':'TXR-1507','form_source_id':SOURCE,'source_revision':'rev','agreement_data':{}},REQUEST)
        for key in ['agent_user_id','id','form_code','form_source_id','source_revision']:
            row=deepcopy(expected);row[key]='different'
            with self.subTest(key=key),self.assertRaises(ValueError):identity.recover(row,expected)

    async def test_long_form_uses_same_optional_contract_with_full_existing_validation(self):
        data=payload();data.update(formCode='TXR-1501',clientAddress='1 QA Road',clientCityStateZip='Dallas TX 75001',clientPhone='2145550123',clientEmail='qa@example.test',paymentCounty='Dallas')
        first=await API._create_txr_1501_draft({'id':USER},data);again=await API._create_txr_1501_draft({'id':USER},data)
        self.assertEqual(first['id'],again['id']);self.assertEqual(len(self.posts),1)

    async def test_ignored_hidden_fields_and_client_supplied_owner_are_not_new_creation_intents(self):
        first=await self.create();data=payload();data.update(showingFee='not applicable',agent_user_id='other',id='other')
        again=await self.create(data);self.assertEqual(again['id'],first['id']);self.assertEqual(len(self.posts),1)

    async def test_new_source_revision_or_signing_map_cannot_reuse_the_original_request(self):
        await self.create()
        with patch.dict(API.TXR_SIGNING_MAP_REVISIONS,{'TXR-1507':'different-map'}):
            with self.assertRaises(ValueError):await self.create()
        self.assertEqual(len(self.posts),1)

    async def test_conflict_without_an_owned_matching_record_is_not_success(self):
        self.client.post.side_effect=None;self.client.post.return_value=Response(409,[])
        with self.assertRaisesRegex(RuntimeError,'Could not save'):await self.create()

    async def test_success_response_must_prove_the_requested_owned_identity(self):
        self.client.post.side_effect=None;self.client.post.return_value=Response(201,[{'id':'foreign','agent_user_id':'other'}])
        with self.assertRaises(ValueError):await self.create()

    async def test_concurrent_changed_intents_have_one_winner_and_no_overwrite(self):
        self.race=True;other=payload();other['clientNames']=['Different QA Client']
        results=await asyncio.gather(self.create(),self.create(other),return_exceptions=True)
        self.assertEqual(sum(isinstance(result,dict) for result in results),1)
        self.assertEqual(sum(isinstance(result,ValueError) for result in results),1)
        self.assertEqual(len(self.rows),1)

    async def test_unrelated_form_wrappers_keep_their_original_insert_shape(self):
        row=await API._create_representation_draft({'id':USER},{'requestId':REQUEST},'TXR-1101',
            lambda data:{'form_source_id':SOURCE,'agreement_data':{},'client_names':['QA Seller']})
        self.assertNotIn('id',self.posts[0]);self.assertNotIn(identity.FINGERPRINT,row['agreement_data'])
        self.assertEqual(len(self.queries),1)
