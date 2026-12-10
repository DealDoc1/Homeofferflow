"""Fictional disclosure save races through the actual owner-scoped handler."""
import asyncio
from copy import deepcopy
from io import BytesIO
import json
from unittest import TestCase
from unittest.mock import AsyncMock, patch
import httpx
from tests.test_seller_review_revision_binding import API, DRAFT

STAMP = '2026-12-09T20:00:00+00:00'
LATER = '2026-12-09T20:01:00+00:00'
USER = {'id': DRAFT['agent_user_id']}

class DisclosureSaveFixture:
    def __init__(self):
        self.record = {'brokerage_id': DRAFT['brokerage_id'], 'agent_user_id': USER['id'], 'listing_workspace_id': None,
            'disclosure_source_id': '66666666-6666-4666-8666-666666666666', 'water_source_id': None,
            'disclosure_source_revision': 'qa', 'water_source_revision': None, 'status': 'draft', 'property_address': '2 New Fictional QA Road',
            'seller_names': ['Seller QA'], 'buyer_names': [], 'response_data': {'range': 'Y'}, 'water_rights_data': {},
            'seller_review_attested': False, 'seller_review_attested_at': None, 'seller_review_attested_by': None, 'seller_review_render_revision': None}
        self.row = {**deepcopy(self.record), 'id': DRAFT['id'], 'property_address': '2 Original Fictional QA Road',
            'updated_at': STAMP, 'signwell_document_id': None}
        self.reads = []; self.writes = []; self.on_patch = None; self.reply = None
        self.client = httpx.AsyncClient
    async def read(self, path):
        self.reads.append(path)
        if 'agent_user_id=eq.' + USER['id'] not in path: raise AssertionError('Owned read required')
        return [deepcopy(self.row)]
    def transport(self, request):
        if request.method != 'PATCH': raise AssertionError('No insert or provider action permitted')
        self.writes.append(request)
        if self.on_patch: self.on_patch()
        params = request.url.params
        for key, value in params.multi_items():
            if key in {'select', 'limit'}: continue
            if key == 'response_data->' + API.signwell_delivery.JOURNAL_KEY:
                if API.signwell_delivery.JOURNAL_KEY in self.row['response_data']: return httpx.Response(200,json=[])
            elif value.startswith('eq.') and str(self.row.get(key)) != value[3:]: return httpx.Response(200,json=[])
            elif value == 'is.null' and self.row.get(key) is not None: return httpx.Response(200,json=[])
        self.row.update(json.loads(request.content)); self.row['updated_at'] = LATER
        return httpx.Response(200,json=self.reply if self.reply is not None else [deepcopy(self.row)])
    def patches(self):
        transport = httpx.MockTransport(self.transport)
        return [patch.object(API, 'SUPABASE_URL', 'https://fictional.supabase.test'), patch.object(API, 'SUPABASE_SERVICE_ROLE_KEY', 'fictional'),
            patch.object(API, '_get', self.read), patch.object(API, '_prepare_seller_disclosure_draft_record', AsyncMock(return_value=(DRAFT['brokerage_id'],deepcopy(self.record)))),
            patch.object(API.httpx, 'AsyncClient', side_effect=lambda *a,**kw:self.client(*a,transport=transport,**kw)),
            patch.object(API, '_verified_user', AsyncMock(return_value=USER))]
    def input(self, **changes): return {'action':'update_seller_disclosure_draft','draftId':self.row['id'],'expectedUpdatedAt':STAMP,**changes}
    def call(self, data=None):
        from contextlib import ExitStack
        raw = json.dumps(data or self.input()).encode(); handler=API.handler.__new__(API.handler);handler.path='/api/admin-dashboard'
        handler.headers={'authorization':'Bearer fictional','Content-Length':str(len(raw))};handler.rfile=BytesIO(raw);out=[]
        with ExitStack() as stack:
            for context in self.patches(): stack.enter_context(context)
            stack.enter_context(patch.object(API,'_json',side_effect=lambda _,status,value:out.append((status,value))))
            handler.do_POST()
        assert len(out)==1,out
        return out[0]

class SellerDisclosureSaveConcurrencyTests(TestCase):
    def test_changed_answers_between_read_and_patch_are_not_overwritten(self):
        f=DisclosureSaveFixture()
        def race(): f.row.update(property_address='Newer Fictional QA Road',updated_at=LATER)
        f.on_patch=race;status,result=f.call()
        self.assertEqual(status,409,result);self.assertEqual(f.row['property_address'],'Newer Fictional QA Road')
        self.assertTrue(result['refreshRequired']);self.assertEqual(len(f.writes),1)

    def test_delivery_claim_between_read_and_patch_stays_intact_even_without_timestamp_change(self):
        f=DisclosureSaveFixture()
        f.on_patch=lambda:f.row['response_data'].update({API.signwell_delivery.JOURNAL_KEY:{'phase':'creating','private':'PRIVATE'}})
        status,result=f.call();self.assertEqual(status,409,result);self.assertIn(API.signwell_delivery.JOURNAL_KEY,f.row['response_data']);self.assertNotIn('PRIVATE',json.dumps(result))

    def test_loaded_version_stays_authoritative_and_stale_save_stops_before_patch(self):
        f=DisclosureSaveFixture();f.row['updated_at']=LATER
        status,result=f.call();self.assertEqual(status,409,result);self.assertEqual(f.writes,[])

    def test_fresh_save_returns_the_owned_persisted_snapshot_with_small_atomic_filters(self):
        f=DisclosureSaveFixture();status,result=f.call();self.assertEqual(status,200,result)
        self.assertEqual(result['draft']['property_address'],f.record['property_address']);self.assertFalse(result['workflowActivated'])
        query=f.writes[0].url.params;self.assertEqual(query['updated_at'],'eq.'+STAMP)
        self.assertEqual(query['response_data->'+API.signwell_delivery.JOURNAL_KEY],'is.null');self.assertEqual(query['signwell_document_id'],'is.null')
        self.assertLess(len(str(f.writes[0].url)),1200)

    def test_legacy_caller_without_version_still_gets_atomic_save_and_new_version(self):
        f=DisclosureSaveFixture();data=f.input();data.pop('expectedUpdatedAt');status,result=f.call(data)
        self.assertEqual(status,200,result);self.assertEqual(f.writes[0].url.params['updated_at'],'eq.'+STAMP)

    def test_bad_loaded_versions_fail_without_a_write_and_missing_server_version_is_unconfirmed(self):
        for value in ['',True,{},'PRIVATE','2026-12-09T20:00:00']:
            f=DisclosureSaveFixture();status,result=f.call(f.input(expectedUpdatedAt=value));self.assertEqual(status,400,result);self.assertEqual(f.writes,[])
        f=DisclosureSaveFixture();f.row.pop('updated_at');status,result=f.call();self.assertEqual(status,503,result);self.assertEqual(f.writes,[])

    def test_untrusted_foreign_or_partial_save_replies_do_not_claim_success(self):
        for reply in [[{'id':'foreign','PRIVATE':'PRIVATE'}],[{'id':DRAFT['id']}],{'PRIVATE':'PRIVATE'}]:
            f=DisclosureSaveFixture();f.reply=reply;status,result=f.call();self.assertEqual(status,503,result);self.assertNotIn('PRIVATE',json.dumps(result));self.assertEqual(len(f.writes),1)

    def test_unchanged_version_reply_is_unconfirmed_even_when_fields_match(self):
        f=DisclosureSaveFixture();f.reply=[{**deepcopy(f.row),**deepcopy(f.record),'updated_at':STAMP}]
        status,result=f.call();self.assertEqual(status,503,result);self.assertTrue(result['saveUnconfirmed'])

    def test_atomic_version_preserves_submillisecond_database_precision(self):
        f=DisclosureSaveFixture();stamp='2026-12-09T20:00:00.123456+00:00';f.row['updated_at']=stamp
        status,result=f.call(f.input(expectedUpdatedAt=stamp));self.assertEqual(status,200,result)
        self.assertEqual(f.writes[0].url.params['updated_at'],'eq.'+stamp)

    def test_provider_or_status_change_between_read_and_patch_is_not_overwritten(self):
        for changes in [{'signwell_document_id':'fictional-tracked'}, {'status':'signed'}]:
            f=DisclosureSaveFixture();f.on_patch=lambda:f.row.update(changes)
            status,result=f.call();self.assertEqual(status,409,result);self.assertEqual(f.row['property_address'],'2 Original Fictional QA Road')
