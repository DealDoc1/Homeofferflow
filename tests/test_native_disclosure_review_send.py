"""No live writes; version-bound native adapter uses existing sender once."""
from copy import deepcopy
import unittest
from unittest.mock import AsyncMock,patch
from lib import native_disclosure_review_send as send
from tests.test_native_disclosure_review import USER, ID, OWNER, STAMP, row, link
from tests.test_native_disclosure_drafts import API
from tests.test_seller_review_revision_binding import Client

LINK_ID='88888888-8888-4888-8888-888888888888'
def request():
    return {'action':'send_native_disclosure_review_requests','nativeDisclosureInvitationVersion':1,
            'draftId':ID,'expectedVersion':STAMP,'sellerEmails':['seller@example.test']}

class NativeReviewSendTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.row=row();self.links=[];self.queries=[]
        self.sender=AsyncMock(return_value={'links':[{'id':LINK_ID,'sellerIndex':1}]})
    async def read(self,q):
        self.queries.append(q)
        if q.startswith('hof_seller_disclosure_drafts?'):return [deepcopy(self.row)]
        return deepcopy(self.links)
    async def call(self,data=None):
        return await send.send(USER,request() if data is None else data,read_rows=self.read,send_links=self.sender)
    async def test_fixed_owner_names_version_and_no_questionnaire_or_client_authority(self):
        value=await self.call();self.assertTrue(value['deliveryAccepted']);self.assertEqual(value['recipientCount'],1)
        self.sender.assert_awaited_once();body=self.sender.await_args.args[1]
        self.assertEqual(body['expectedUpdatedAt'],STAMP);self.assertFalse(body['questionnaireEnabled'])
        self.assertEqual(body['sellerReviews'],[{'sellerIndex':1,'sellerName':self.row['seller_names'][0],'sellerEmail':'seller@example.test'}])
        self.assertNotIn('email',str(value));self.assertNotIn('token',str(value))
    async def test_two_sellers_use_distinct_email_and_saved_order(self):
        self.row['seller_names'].append('QA Two');data=request();data['sellerEmails']=['UPPER@EXAMPLE.TEST','second@example.test']
        self.sender.return_value={'links':[{'id':LINK_ID,'sellerIndex':1},{'id':ID,'sellerIndex':2}]}
        self.assertEqual((await self.call(data))['recipientCount'],2)
        self.assertEqual(self.sender.await_args.args[1]['sellerReviews'][0]['sellerEmail'],'upper@example.test')
    async def test_existing_pending_viewed_verified_or_complete_prevents_new_credentials(self):
        for change in ({},{'viewed_at':STAMP},{'verified_at':STAMP},{'seller_attested_at':STAMP}):
            self.links=[link(expires_at='2099-01-01T00:00:00Z',**change)]
            with self.subTest(change=change),self.assertRaises(PermissionError):await self.call()
        self.sender.assert_not_awaited()
    async def test_wrong_or_changed_record_never_reaches_sender(self):
        for change in ({'updated_at':'2026-12-11T00:00:00Z'},{'status':'sent'},
                       {'signwell_document_id':LINK_ID},{'agent_user_id':LINK_ID}):
            self.row={**row(),**change}
            with self.subTest(change=change),self.assertRaises((PermissionError,RuntimeError)):await self.call()
        self.sender.assert_not_awaited()
    async def test_invalid_or_overridden_request_refuses_before_reads(self):
        for change in ({'nativeDisclosureInvitationVersion':True},{'sellerEmails':['same@example.test']*2},
                       {'sellerEmails':['bad']},{'sellerEmails':[]},{'expectedVersion':'bad'},
                       {'expectedVersion':None},{'sellerNames':['fake']},{'draftId':'bad'}):
            self.queries=[]
            with self.subTest(change=change),self.assertRaises(ValueError):await self.call({**request(),**change})
            self.assertEqual(self.queries,[])
        self.sender.assert_not_awaited()
    async def test_sender_failure_or_partial_result_never_retries(self):
        self.sender.side_effect=TimeoutError('PRIVATE')
        with self.assertRaises(TimeoutError):await self.call()
        self.sender.assert_awaited_once()
        self.sender.side_effect=None;self.sender.return_value={'links':[]}
        with self.assertRaises(RuntimeError):await self.call()
        self.assertEqual(self.sender.await_count,2) # Two separate explicit test invocations.
    async def test_answer_change_during_delivery_never_confirms_current_answer_success_or_retries(self):
        async def changed(*_):
            self.row['updated_at']='2026-12-11T00:00:00Z'
            return {'links':[{'id':LINK_ID,'sellerIndex':1}]}
        self.sender.side_effect=changed
        with self.assertRaises(PermissionError):await self.call()
        self.sender.assert_awaited_once()

    async def test_actual_existing_sender_filters_version_before_any_credential_or_email(self):
        data={'draftId':ID,'expectedUpdatedAt':STAMP,'sellerReviews':[{'sellerIndex':1,'sellerEmail':'seller@example.test'}]}
        get=AsyncMock(return_value=[]);email=AsyncMock()
        with patch.object(API,'_get',get),patch.object(API,'_deliver_seller_review_email',email),patch.object(API.httpx,'AsyncClient') as client:
            with self.assertRaises(PermissionError):await API._create_seller_disclosure_review_link(USER,data)
        self.assertIn('&updated_at=eq.2026-12-10T08%3A00%3A00Z',get.await_args.args[0]);email.assert_not_awaited();client.assert_not_called()
    async def test_invalid_expected_version_does_not_query_or_retire_existing_credentials(self):
        with patch.object(API,'_get',AsyncMock()) as get,patch.object(API.httpx,'AsyncClient') as client:
            with self.assertRaises(ValueError):await API._create_seller_disclosure_review_link(USER,{'draftId':ID,'expectedUpdatedAt':None})
        get.assert_not_awaited();client.assert_not_called()

class NativeReviewSendHandlerTests(unittest.TestCase):
    def call(self, *, failure=None, user=USER, body=None):
        import json
        from io import BytesIO
        raw=json.dumps(body or request()).encode();h=API.handler.__new__(API.handler);h.path='/api/admin-dashboard'
        h.headers={'authorization':'Bearer fictional','Content-Length':str(len(raw))};h.rfile=BytesIO(raw);out=[]
        value={'nativeDisclosureInvitationVersion':1,'draftId':ID,'userId':OWNER,'expectedVersion':STAMP,'recipientCount':1,'deliveryAccepted':True}
        with patch.object(API,'SUPABASE_URL','https://fixture.supabase.test'),patch.object(API,'SUPABASE_SERVICE_ROLE_KEY','fictional'),patch.object(API,'_verified_user',AsyncMock(return_value=user)),patch.object(send,'send',AsyncMock(side_effect=failure,return_value=value)) as action,patch.object(API,'_json',side_effect=lambda _,code,result:out.append((code,result))):
            h.do_POST()
        return out[0],action.await_count
    def test_route_calls_fixed_sender_once_and_requires_authentication(self):
        result,count=self.call();self.assertEqual(result[0],200);self.assertEqual(count,1)
        result,count=self.call(user=None);self.assertEqual(result[0],401);self.assertEqual(count,0)
    def test_route_failure_responses_never_echo_provider_or_recipient_data(self):
        import json
        for error,status in [(PermissionError('PRIVATE@example.test'),409),(ValueError('PRIVATE'),400),(TimeoutError('PRIVATE'),503)]:
            result,count=self.call(failure=error);self.assertEqual(result[0],status);self.assertEqual(count,1);self.assertNotIn('PRIVATE',json.dumps(result))
