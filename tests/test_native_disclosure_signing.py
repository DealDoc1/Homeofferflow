"""Native confirmation binding around existing disclosure signing rules; no provider calls."""
from copy import deepcopy
import unittest
from unittest.mock import AsyncMock,patch
from lib import native_disclosure_signing as native
from tests.test_native_disclosure_review import row,USER,ID,STAMP
from tests.test_txr_1507_renderer import blank_two_page_pdf
from tests.test_native_disclosure_drafts import API

DOC='88888888-8888-4888-8888-888888888888'
def plan():
    draft=row();draft['seller_review_attested']=True
    return {'draft':draft,'pdf_bytes':blank_two_page_pdf(),'fields':[{'api_id':'seller-sign','recipient_id':'1','page':2,'x':20,'y':100,'width':120,'height':24,'type':'signature'}],
            'recipients':[{'id':'1','name':draft['seller_names'][0],'email':'seller@example.test'}],
            'render_context':{'source_sha256':'a'*64},'signing_data':{},'layout_context':{}}
def request(action='review_native_disclosure_signing'):
    return {'action':action,'nativeDisclosureSigningVersion':1,'draftId':ID,'expectedVersion':STAMP,'signerEmails':['seller@example.test']}

class NativeDisclosureSigningTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.plan=plan();self.prepare=AsyncMock(return_value=self.plan)
        self.deliver=AsyncMock(return_value={'ok':True,'documentId':DOC,'recipientCount':1,'testMode':True,'status':'Sent','signingUrls':[{'url':'PRIVATE'}]})
    async def call(self,data):return await native.handle(USER,data,prepare=self.prepare,deliver=self.deliver)
    async def confirmed(self,action='send_native_disclosure_signing'):
        value=await self.call(request());data={**request(action),'packetFingerprint':value['packetFingerprint']}
        if action=='send_native_disclosure_signing':data.update(confirmed=True,confirmedRecipients=[{k:v for k,v in row.items() if k!='role'} for row in value['recipients']])
        return data
    async def test_review_and_preview_are_read_only_and_bind_original_pdf_and_headers(self):
        value=await self.call(request());self.assertEqual(value['packet'],{'included':['TREC-55-1'],'pageCount':2})
        self.assertEqual(value['recipients'][0]['role'],'Seller');self.assertEqual(len(value['packetFingerprint']),64)
        pdf,headers=await self.call(await self.confirmed('preview_native_disclosure_signing'))
        self.assertEqual(pdf,self.plan['pdf_bytes']);self.assertEqual(headers['X-HomeOfferFlow-Disclosure-Version'],STAMP)
        self.assertEqual(headers['X-HomeOfferFlow-Packet-Fingerprint'],value['packetFingerprint']);self.deliver.assert_not_awaited()
    async def test_send_passes_exact_verified_plan_once_and_strips_private_provider_fields(self):
        data=await self.confirmed();value=await self.call(data);self.deliver.assert_awaited_once()
        self.assertIs(self.deliver.await_args.kwargs['_prepared_plan'],self.plan)
        self.assertEqual(value['documentId'],DOC);self.assertTrue(value['deliveryConfirmed']);self.assertNotIn('PRIVATE',str(value));self.assertNotIn('signingUrls',value)
    async def test_two_sellers_two_buyers_and_water_use_shared_saved_order(self):
        draft=self.plan['draft'];draft['seller_names'].append('QA Second');draft['buyer_names']=['QA Buyer One','QA Buyer Two'];draft['water_source_id']=DOC;draft['water_source_revision']='water-v1'
        names=draft['seller_names']+draft['buyer_names'];self.plan['recipients']=[{'id':str(i),'name':n,'email':f'qa{i}@example.test'} for i,n in enumerate(names,1)]
        data=request();data['signerEmails']=[row['email'] for row in self.plan['recipients']]
        value=await self.call(data);self.assertEqual([row['role'] for row in value['recipients']],['Seller','Seller','Buyer','Buyer']);self.assertEqual(value['packet']['included'],['TREC-55-1','TREC-61-0'])
    async def test_answer_source_field_or_recipient_change_invalidates_confirmed_packet(self):
        for change in (lambda p:p['draft']['response_data'].update(roof='changed'),lambda p:p['render_context'].update(source_sha256='b'*64),lambda p:p['fields'][0].update(y=999),lambda p:p['recipients'][0].update(email='other@example.test')):
            self.plan=plan();self.prepare.return_value=self.plan;data=await self.confirmed();change(self.plan)
            with self.assertRaises(PermissionError):await self.call(data)
        self.deliver.assert_not_awaited()
    async def test_stale_foreign_tracked_and_journalled_records_never_send(self):
        for change in ({'updated_at':'2026-12-11T00:00:00Z'},{'agent_user_id':DOC},{'signwell_document_id':DOC},{'response_data':{'_hof_signature_delivery':{}}},{'status':'sent'}):
            self.plan=plan();self.prepare.return_value=self.plan;data=await self.confirmed();self.plan['draft'].update(change)
            with self.assertRaises(PermissionError):await self.call(data)
        self.deliver.assert_not_awaited()
    async def test_missing_current_seller_review_refuses_at_shared_prepare_without_delivery(self):
        self.prepare.side_effect=PermissionError('Every seller must review')
        with self.assertRaises(PermissionError):await self.call(request())
        self.deliver.assert_not_awaited()
    async def test_no_blanket_confirmation_or_contact_override_before_delivery(self):
        for change in ({'confirmed':False},{'confirmed':1},{'packetFingerprint':'0'*64},{'confirmedRecipients':[]},{'extra':'PRIVATE'}):
            data=await self.confirmed();data.update(change)
            with self.subTest(change=change),self.assertRaises((ValueError,PermissionError)):await self.call(data)
        self.deliver.assert_not_awaited()
    async def test_delivery_failure_pending_or_wrong_receipt_never_retries_or_claims_confirmed(self):
        data=await self.confirmed()
        for change in ({'status':'pending'},{'ok':False},{'documentId':'bad'},{'recipientCount':True}):
            self.deliver.return_value={'ok':True,'documentId':DOC,'recipientCount':1,'testMode':True,'status':'sent',**change}
            with self.assertRaises((ValueError,RuntimeError)):await self.call(data)
        self.assertEqual(self.deliver.await_count,4) # Separate explicit test calls, no internal retry.
        self.deliver.reset_mock();self.deliver.side_effect=TimeoutError('PRIVATE')
        with self.assertRaises(TimeoutError):await self.call(data)
        self.deliver.assert_awaited_once()
    async def test_invalid_envelope_version_and_timestamp_do_not_render(self):
        for change in ({'nativeDisclosureSigningVersion':True},{'expectedVersion':'bad'},{'draftId':'bad'},{'source':'override'}):
            with self.assertRaises(ValueError):await self.call({**request(),**change})
        self.prepare.assert_not_awaited();self.deliver.assert_not_awaited()

class NativeDisclosureSigningHandlerTests(unittest.TestCase):
    def call(self,data,user=USER,failure=None):
        import json
        from io import BytesIO
        raw=json.dumps(data).encode();h=API.handler.__new__(API.handler);h.path='/api/admin-dashboard';h.headers={'authorization':'Bearer fictional','Content-Length':str(len(raw))};h.rfile=BytesIO(raw);out=[]
        with patch.object(API,'SUPABASE_URL','https://fixture.supabase.test'),patch.object(API,'SUPABASE_SERVICE_ROLE_KEY','fictional'),patch.object(API,'_verified_user',AsyncMock(return_value=user)),patch.object(native,'handle',AsyncMock(side_effect=failure,return_value={'safe':True})) as action,patch.object(API,'_json',side_effect=lambda _,code,value:out.append((code,value))):h.do_POST()
        return out[0],action.await_count
    def test_authentication_precedes_any_render_or_delivery(self):
        value,count=self.call(request(),user=None);self.assertEqual(value[0],401);self.assertEqual(count,0)
        value,count=self.call(request());self.assertEqual(value[0],200);self.assertEqual(count,1)
    def test_errors_are_fixed_and_never_echo_provider_values(self):
        for error,status in ((PermissionError('PRIVATE'),409),(ValueError('PRIVATE'),400),(RuntimeError('PRIVATE'),503)):
            value,count=self.call(request(),failure=error);self.assertEqual(value[0],status);self.assertEqual(count,1);self.assertNotIn('PRIVATE',str(value))
