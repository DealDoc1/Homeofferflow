"""Read-only current-review evidence; fictional rows and actual handler."""
from copy import deepcopy
from datetime import datetime, timezone
from io import BytesIO
import json
import unittest
from unittest.mock import AsyncMock, Mock, patch
from lib import native_disclosure_review as review, native_disclosure_drafts as drafts
from lib.seller_disclosure_explanations import RENDER_REVISION
from tests.test_native_disclosure_drafts import API, USER, ID, OWNER, SOURCE, payload

REV='44444444-4444-4444-8444-444444444444'
BROKER='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'
STAMP='2026-12-10T08:00:00Z'
NOW=datetime(2026,12,10,12,tzinfo=timezone.utc)

def row():
    return {**drafts.typed_input(payload()['intake']), 'id':ID,'agent_user_id':OWNER,'brokerage_id':BROKER,
            'review_content_revision':REV,'disclosure_source_revision':'qa-main','water_source_revision':None,
            'status':'draft','seller_review_attested':False,'signwell_document_id':None,'updated_at':STAMP}

def link(index=1,name='José QA 李',**changes):
    return {'draft_id':ID,'agent_user_id':OWNER,'brokerage_id':BROKER,'seller_index':index,'seller_name':name,
            'seller_attested_name':name,'seller_attested_at':None,'review_content_revision':REV,
            'review_render_revision':RENDER_REVISION,'revoked_at':None,'expires_at':'2026-12-11T00:00:00Z',
            'viewed_at':None,'verified_at':None,'created_at':STAMP,**changes}

def request():
    return {'action':'get_native_disclosure_review_progress','nativeDisclosureReviewVersion':1,'draftId':ID,'expectedVersion':STAMP}

class NativeDisclosureReviewTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):self.row=row();self.links=[];self.queries=[];self.mode=None
    async def read_rows(self,query):
        self.queries.append(query)
        self.assertIn('agent_user_id=eq.'+OWNER,query)
        if query.startswith('hof_seller_disclosure_drafts?'):return [deepcopy(self.row)]
        self.assertIn('brokerage_id=eq.'+BROKER,query);self.assertIn('review_content_revision=eq.'+REV,query)
        if self.mode=='race':self.row['updated_at']='2026-12-10T09:00:00Z'
        return deepcopy(self.links)
    async def run_read(self,data=None):return await review.read(USER,data or request(),read_rows=self.read_rows,now=NOW)
    async def test_no_request_and_two_seller_states_use_only_current_draft_names(self):
        self.row['seller_names'].append('QA Seller Two');self.links=[link(viewed_at=STAMP),link(2,'QA Seller Two',verified_at=STAMP)]
        result=await self.run_read();self.assertEqual([s['state'] for s in result['sellers']],['viewed','verified']);self.assertFalse(result['allSellersReviewed'])
        self.links=[];self.assertEqual((await self.run_read())['sellers'][0]['state'],'not_requested');self.assertEqual(len(self.queries),6)
        self.assertNotIn('token',','.join(self.queries));self.assertNotIn('seller_email',','.join(self.queries))
    async def test_current_durable_attestation_survives_link_expiry_without_cached_boolean(self):
        self.links=[link(seller_attested_at=STAMP,expires_at='2020-01-01T00:00:00Z')]
        result=await self.run_read();self.assertTrue(result['allSellersReviewed']);self.assertEqual(result['sellers'][0]['state'],'complete')
        self.assertFalse(self.row['seller_review_attested'])
    async def test_cached_boolean_wrong_attested_name_render_or_revocation_never_completes(self):
        self.row['seller_review_attested']=True
        for change in [{'seller_attested_name':'Someone else'},{'review_render_revision':'old'},{'revoked_at':STAMP},{'seller_attested_at':None}]:
            self.links=[link(seller_attested_at=STAMP,**change)] if 'seller_attested_at' not in change else [link(**change)]
            self.assertFalse((await self.run_read())['allSellersReviewed'],change)
    async def test_expired_and_current_pending_requests_are_distinguished(self):
        for change,state in [({},'awaiting_review'),({'expires_at':'2020-01-01T00:00:00Z'},'expired'),({'review_render_revision':'old'},'needs_new_review')]:
            self.links=[link(**change)];self.assertEqual((await self.run_read())['sellers'][0]['state'],state)
    async def test_wrong_owner_draft_revision_scope_or_malformed_dates_fail_closed(self):
        for change in [{'agent_user_id':BROKER},{'draft_id':SOURCE},{'review_content_revision':BROKER},{'brokerage_id':SOURCE},{'seller_index':True},{'expires_at':'bad'}]:
            self.links=[link(**change)]
            with self.subTest(change=change),self.assertRaises(RuntimeError):await self.run_read()
    async def test_changed_or_foreign_draft_and_oversized_inventory_cannot_claim_progress(self):
        self.mode='race'
        with self.assertRaises(PermissionError):await self.run_read()
        self.mode=None;self.row=row();self.row['agent_user_id']=BROKER
        with self.assertRaises(RuntimeError):await self.run_read()
        self.row=row();self.links=[link()]*101
        with self.assertRaises(RuntimeError):await self.run_read()
    async def test_strict_envelope_and_version_refuse_before_review_query(self):
        for change in [{'nativeDisclosureReviewVersion':True},{'nativeDisclosureReviewVersion':2},{'extra':'reject'},{'draftId':'bad'}]:
            self.queries=[]
            with self.subTest(change=change),self.assertRaises(ValueError):await self.run_read({**request(),**change})
            self.assertEqual(self.queries,[])
        with self.assertRaises(PermissionError):await self.run_read({**request(),'expectedVersion':'2020-01-01T00:00:00Z'})
        self.assertFalse(any(q.startswith('hof_seller_disclosure_review_links') for q in self.queries))
    async def test_shared_signing_gate_and_native_completion_agree_for_each_seller(self):
        self.row['seller_names'].append('QA Seller Two')
        self.links=[link(seller_attested_at=STAMP),link(2,'QA Seller Two',seller_attested_at=STAMP)]
        original=deepcopy(self.links)
        for change in [{},{'revoked_at':STAMP},{'seller_index':1},{'seller_attested_name':'Wrong'},{'review_render_revision':'old'}]:
            links=deepcopy(original);links[1].update(change);self.links=links
            actual=await self.run_read();expected=await API._seller_reviews_complete_for_draft(self.row,review_links=links)
            self.assertEqual(actual['allSellersReviewed'],expected)

class NativeDisclosureReviewHandlerTests(unittest.TestCase):
    def call(self, failure=None, user=USER, link_changes=None):
        rows=[row()];links=[link(verified_at=STAMP,**(link_changes or {}))]
        async def get(query):
            if failure:raise failure
            return deepcopy(links if query.startswith('hof_seller_disclosure_review_links') else rows)
        raw=json.dumps(request()).encode();h=API.handler.__new__(API.handler);h.path='/api/admin-dashboard'
        h.headers={'authorization':'Bearer fictional','Content-Length':str(len(raw))};h.rfile=BytesIO(raw);out=[]
        clock=Mock(wraps=datetime);clock.now.return_value=NOW
        with patch.object(review,'datetime',clock),patch.object(API,'SUPABASE_URL','https://fixture.supabase.test'),patch.object(API,'SUPABASE_SERVICE_ROLE_KEY','fictional'),patch.object(API,'_verified_user',AsyncMock(return_value=user)),patch.object(API,'_get',side_effect=get),patch.object(API,'_json',side_effect=lambda _,code,value:out.append((code,value))):h.do_POST()
        self.assertEqual(len(out),1);return out[0]
    def test_actual_handler_returns_minimal_read_only_projection(self):
        status,value=self.call();self.assertEqual(status,200);self.assertEqual(value['sellers'][0]['state'],'verified')
        self.assertEqual(set(value),{'nativeDisclosureReviewVersion','draftId','userId','expectedVersion','sellers','allSellersReviewed'})
        self.assertNotIn('brokerage',json.dumps(value));self.assertNotIn('token',json.dumps(value))
    def test_actual_handler_keeps_expired_unattested_review_distinct(self):
        status,value=self.call(link_changes={'expires_at':'2020-01-01T00:00:00Z'})
        self.assertEqual(status,200);self.assertEqual(value['sellers'][0]['state'],'expired')
        self.assertFalse(value['allSellersReviewed'])
    def test_service_failures_are_safe_and_do_not_become_success(self):
        for failure,code in [(PermissionError('PRIVATE'),409),(ValueError('PRIVATE'),400),(RuntimeError('PRIVATE'),503)]:
            status,value=self.call(failure);self.assertEqual(status,code);self.assertNotIn('PRIVATE',json.dumps(value))

    def test_unauthenticated_request_cannot_read_review_progress(self):
        status,value=self.call(user=None);self.assertEqual(status,401);self.assertNotIn('sellers',value)
