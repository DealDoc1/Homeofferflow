"""Same-ID native disclosure recovery with fictional transport only."""
from contextlib import ExitStack
from copy import deepcopy
from io import BytesIO
import json
import time
import unittest
from unittest.mock import AsyncMock, patch
import httpx
from lib import native_disclosure_recovery as recovery, native_disclosure_signing, signwell_delivery
from tests.test_native_disclosure_signing import plan, USER, ID, STAMP, DOC, API

REAL_CLIENT = httpx.AsyncClient
ATTEMPT = '99999999-9999-4999-8999-999999999999'


def fixture(four=False):
    value = plan()
    if four:
        value['draft']['seller_names'].append('QA Second 李')
        value['draft']['buyer_names'] = ['QA Buyer One', 'QA Buyer Two']
        value['draft'].update(water_source_id=DOC, water_source_revision='water-qa')
        value['recipients'] = [{'id': str(i), 'name': name, 'email': f'party{i}@example.test'}
            for i, name in enumerate(value['draft']['seller_names'] + value['draft']['buyer_names'], 1)]
    value['draft']['signwell_document_id'] = DOC
    payload, context = API._seller_disclosure_signing_request(USER, value)
    fingerprint = signwell_delivery.request_fingerprint(payload, context)
    journal = {'version': 1, 'document_id': DOC, 'phase': 'prepared', 'fingerprint': fingerprint,
        'attempt_id': ATTEMPT, 'started_at': 1.0, 'recipients': deepcopy(value['recipients'])}
    value['draft']['response_data'][signwell_delivery.JOURNAL_KEY] = journal
    return value


def body(action='review_native_disclosure_recovery'):
    return {'action': action, 'nativeDisclosureRecoveryVersion': 1, 'draftId': ID, 'expectedVersion': STAMP}


class NativeDisclosureRecoveryTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.plan = fixture()
        self.read = AsyncMock(side_effect=lambda _: [deepcopy(self.plan['draft'])])
        self.prepare = AsyncMock(side_effect=lambda *_: deepcopy(self.plan))
        self.verify = AsyncMock()
        self.deliver = AsyncMock(return_value={'ok': True, 'documentId': DOC, 'recipientCount': 1,
            'testMode': True, 'status': 'sent', 'signingUrls': ['PRIVATE']})

    async def call(self, data):
        return await recovery.handle(USER, data, read_rows=self.read, prepare=self.prepare,
            verify=self.verify, deliver=self.deliver)

    async def confirmed(self, action='resume_native_disclosure_signing'):
        review = await self.call(body())
        data = {**body(action), 'recoveryFingerprint': review['recoveryFingerprint']}
        if action == 'resume_native_disclosure_signing':
            data.update(confirmed=True, confirmedRecipients=deepcopy(self.plan['recipients']))
        return data

    async def test_review_and_preview_bind_same_identity_original_contacts_and_semantic_packet(self):
        for four in (False, True):
            self.plan = fixture(four)
            result = await self.call(body())
            self.assertEqual(result['documentId'], DOC)
            self.assertEqual([r['role'] for r in result['recipients']], ['Seller', 'Seller', 'Buyer', 'Buyer'] if four else ['Seller'])
            self.assertEqual(result['packet']['included'], ['TREC-55-1', 'TREC-61-0'] if four else ['TREC-55-1'])
            pdf, headers = await self.call(await self.confirmed('preview_native_disclosure_recovery'))
            self.assertEqual(pdf, self.plan['pdf_bytes'])
            self.assertEqual(headers['X-HomeOfferFlow-Document-Id'], DOC)
            self.assertEqual(headers['X-HomeOfferFlow-Packet-Fingerprint'], result['recoveryFingerprint'])
            self.assertNotIn('fingerprint', result)  # No private request journal.
            self.assertNotIn('attempt_id', str(result))
        self.deliver.assert_not_awaited()

    async def test_explicit_resume_uses_exact_verified_plan_and_never_accepts_new_contacts(self):
        data = await self.confirmed()
        value = await self.call(data)
        self.assertEqual(value['documentId'], DOC); self.assertTrue(value['deliveryConfirmed'])
        args = self.deliver.await_args
        self.assertTrue(args.kwargs['_recovery'])
        self.assertEqual(args.kwargs['_prepared_plan']['draft']['signwell_document_id'], DOC)
        self.assertEqual(args.args[1]['signerEmails'], ['seller@example.test'])
        self.assertNotIn('PRIVATE', str(value)); self.deliver.assert_awaited_once()
        with self.assertRaises(PermissionError):
            native_disclosure_signing.review(USER, self.plan, ID, STAMP)

    async def test_missing_unknown_stale_foreign_or_malformed_tracking_never_prepares(self):
        defects = [lambda p:p['draft'].update(signwell_document_id=None),
            lambda p:p['draft'].update(agent_user_id=DOC), lambda p:p['draft'].update(updated_at='2026-12-11T00:00:00Z'),
            lambda p:p['draft']['response_data'].pop(signwell_delivery.JOURNAL_KEY),
            *[lambda p,k=k,v=v:p['draft']['response_data'][signwell_delivery.JOURNAL_KEY].update({k:v})
              for k,v in [('version',True),('document_id',ID),('phase','creating'),('phase','finished'),('attempt_id','bad'),
                          ('fingerprint','bad'),('started_at',True),('started_at',float('nan')),('recipients',[])]]]
        for defect in defects:
            self.plan = fixture(); defect(self.plan)
            with self.assertRaises((PermissionError, ValueError, RuntimeError)):
                await self.call(body())
        self.prepare.assert_not_awaited(); self.verify.assert_not_awaited(); self.deliver.assert_not_awaited()

    async def test_changed_packet_attempt_phase_or_recipient_invalidates_confirmation(self):
        for change in (lambda p:p['fields'][0].update(y=999), lambda p:p['render_context'].update(source_sha256='b'*64),
                lambda p:p['draft']['response_data'].update(notes='changed'),
                lambda p:p['draft']['response_data'][signwell_delivery.JOURNAL_KEY].update(attempt_id=DOC),
                lambda p:p['draft']['response_data'][signwell_delivery.JOURNAL_KEY].update(phase='sending'),
                lambda p:p['recipients'][0].update(email='other@example.test')):
            self.plan = fixture(); data = await self.confirmed(); change(self.plan)
            with self.assertRaises(PermissionError): await self.call(data)
        self.deliver.assert_not_awaited()

    async def test_refuses_contact_overrides_truthy_confirmation_and_injected_identity(self):
        data = await self.confirmed()
        for change in ({'signerEmails':['other@example.test']},{'confirmed':1},{'confirmed':False},
                       {'confirmedRecipients':[]},{'documentId':ID},{'expectedVersion':'bad'}, {'nativeDisclosureRecoveryVersion':True}):
            with self.assertRaises((ValueError, PermissionError)): await self.call({**data, **change})
        self.deliver.assert_not_awaited()

    async def test_prepare_race_provider_refusal_and_unknown_dispatch_do_not_retry(self):
        data = await self.confirmed()
        changed = deepcopy(self.plan); changed['draft']['signwell_document_id'] = ID
        self.prepare.side_effect = None; self.prepare.return_value = changed
        with self.assertRaises(PermissionError): await self.call(data)
        self.prepare.return_value = self.plan
        self.verify.side_effect = signwell_delivery.DeliveryPending('PRIVATE')
        with self.assertRaises(signwell_delivery.DeliveryPending): await self.call(data)
        self.deliver.assert_not_awaited(); self.verify.side_effect = None
        for change in ({'documentId':ID},{'status':'pending'},{'recipientCount':True},{'testMode':'true'}):
            self.deliver.return_value = {'ok':True,'documentId':DOC,'status':'sent','recipientCount':1,'testMode':True,**change}
            with self.assertRaises(RuntimeError): await self.call(data)
        self.deliver.reset_mock(); self.deliver.side_effect = TimeoutError('PRIVATE')
        with self.assertRaises(TimeoutError): await self.call(data)
        self.deliver.assert_awaited_once()


class RecoveryProviderBoundaryTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.stack = ExitStack(); self.addCleanup(self.stack.close)
        self.stack.enter_context(patch.multiple(API, TXR_SIGNING_ENABLED=True, SIGNWELL_ENABLED=True,
            SIGNWELL_API_KEY='fictional', SIGNWELL_TEST_MODE=True, SUPABASE_URL='https://fixture.supabase.test'))
        self.plan = fixture()
        self.payload, context = API._seller_disclosure_signing_request(USER, self.plan)
        self.document = {**deepcopy(self.payload), 'id':DOC,'status':'draft'}
        self.document['metadata'][signwell_delivery.FINGERPRINT_KEY] = signwell_delivery.request_fingerprint(self.payload, context)
        self.calls = []; self.provider_status = 200; self.rows = [deepcopy(self.plan['draft'])]
        self.zero_claim = False; self.send_timeout = False
        self.stack.enter_context(patch.object(API, '_get', AsyncMock(side_effect=lambda _: deepcopy(self.rows))))
        self.reserve = self.stack.enter_context(patch.object(API, '_reserve_owned_signing_sources', AsyncMock()))
        def handle(req):
            self.calls.append((req.method, str(req.url)))
            if req.url.host == 'www.signwell.com':
                if req.method == 'GET': return httpx.Response(self.provider_status, json=deepcopy(self.document))
                self.assertEqual(req.method,'POST'); self.assertEqual(req.url.path, f'/api/v1/documents/{DOC}/send')
                self.assertEqual(self.rows[0]['response_data'][signwell_delivery.JOURNAL_KEY]['phase'], 'sending')
                if self.send_timeout: raise httpx.ReadTimeout('fictional unknown')
                self.document['status']='sent'; return httpx.Response(200, json=deepcopy(self.document))
            self.assertEqual(req.method,'PATCH'); data=json.loads(req.content)
            if self.zero_claim: return httpx.Response(200,json=[])
            if 'updated_at' in req.url.params:
                self.assertEqual(req.url.params['updated_at'], 'eq.'+self.rows[0]['updated_at'])
            self.rows[0].update(data); return httpx.Response(200,json=deepcopy(self.rows))
        transport = httpx.MockTransport(handle)
        self.stack.enter_context(patch.object(API.httpx, 'AsyncClient', lambda **kw: REAL_CLIENT(transport=transport, **kw)))

    async def test_actual_provider_read_matches_original_request_and_has_no_mutations(self):
        await API._verify_owned_disclosure_recovery(USER,self.plan)
        self.assertEqual(self.calls,[('GET',f'https://www.signwell.com/api/v1/documents/{DOC}')])
        self.reserve.assert_not_awaited()

    async def test_changed_provider_identity_fields_recipients_controls_or_status_refuse(self):
        original=deepcopy(self.document)
        for change in (lambda d:d.update(id=ID),lambda d:d['metadata'].update(hof_request_fingerprint='0'*64),
                lambda d:d['fields'][0][0].update(y=999),lambda d:d['recipients'][0].update(email='other@example.test'),
                lambda d:d.update(checkbox_groups=[{'invalid':'injected'}]),lambda d:d.update(status='sent'),
                lambda d:d.update(status='unknown')):
            self.document=deepcopy(original); change(self.document)
            with self.assertRaises((ValueError,PermissionError,RuntimeError)):
                await API._verify_owned_disclosure_recovery(USER,self.plan)
        self.assertTrue(all(method=='GET' for method,_ in self.calls)); self.reserve.assert_not_awaited()

    async def test_provider_failure_cooldown_and_local_race_cannot_authorize_recovery(self):
        self.provider_status=503
        with self.assertRaises(signwell_delivery.DeliveryPending): await API._verify_owned_disclosure_recovery(USER,self.plan)
        self.provider_status=200
        journal=self.plan['draft']['response_data'][signwell_delivery.JOURNAL_KEY]
        journal.update(phase='sending',started_at=time.time())
        with self.assertRaises(signwell_delivery.DeliveryPending): await API._verify_owned_disclosure_recovery(USER,self.plan)
        journal.update(phase='prepared'); self.rows=[]
        with self.assertRaises(PermissionError): await API._verify_owned_disclosure_recovery(USER,self.plan)
        self.assertTrue(all(method=='GET' for method,_ in self.calls))

    async def test_real_adapter_resumes_same_id_once_after_cas_with_no_create(self):
        read=AsyncMock(side_effect=lambda _:deepcopy(self.rows))
        prepare=AsyncMock(side_effect=lambda *_: {**deepcopy(self.plan),'draft':deepcopy(self.rows[0])})
        async def call(data): return await recovery.handle(USER,data,read_rows=read,prepare=prepare,
            verify=API._verify_owned_disclosure_recovery,deliver=API._send_seller_disclosure_for_signature)
        review=await call(body()); self.assertTrue(all(m=='GET' for m,_ in self.calls))
        receipt=await call({**body('resume_native_disclosure_signing'),'recoveryFingerprint':review['recoveryFingerprint'],
            'confirmed':True,'confirmedRecipients':deepcopy(self.plan['recipients'])})
        self.assertTrue(receipt['deliveryConfirmed']); self.assertEqual(self.rows[0]['status'],'sent')
        posts=[url for m,url in self.calls if m=='POST']
        self.assertEqual(posts,[f'https://www.signwell.com/api/v1/documents/{DOC}/send'])
        self.reserve.assert_awaited_once()

    async def test_lost_send_and_failed_cas_never_create_or_repeat(self):
        for zero,timeout in ((True,False),(False,True)):
            self.zero_claim=zero; self.send_timeout=timeout; self.calls=[]
            with self.assertRaises(signwell_delivery.DeliveryPending):
                await API._send_seller_disclosure_for_signature(USER,{},_prepared_plan=self.plan,_recovery=True)
            posts=[url for m,url in self.calls if m=='POST']
            self.assertEqual(posts,[] if zero else [f'https://www.signwell.com/api/v1/documents/{DOC}/send'])


class RecoveryHandlerTests(unittest.TestCase):
    def call(self, data, user=USER, failure=None):
        raw=json.dumps(data).encode(); h=API.handler.__new__(API.handler); h.path='/api/admin-dashboard'
        h.headers={'authorization':'Bearer fictional','Content-Length':str(len(raw))}; h.rfile=BytesIO(raw); out=[]
        with patch.object(API,'SUPABASE_URL','https://fixture.supabase.test'),patch.object(API,'SUPABASE_SERVICE_ROLE_KEY','fictional'),patch.object(API,'_verified_user',AsyncMock(return_value=user)),patch.object(recovery,'handle',AsyncMock(side_effect=failure,return_value={'safe':True})) as action,patch.object(API,'_json',side_effect=lambda _,code,value:out.append((code,value))):h.do_POST()
        return out[0],action.await_count

    def test_auth_and_fixed_error_redaction(self):
        value,count=self.call(body(),user=None);self.assertEqual(value[0],401);self.assertEqual(count,0)
        value,count=self.call(body());self.assertEqual(value[0],200);self.assertEqual(count,1)
        for error,status in ((PermissionError('PRIVATE'),409),(ValueError('PRIVATE'),400),(RuntimeError('PRIVATE'),503)):
            value,count=self.call(body(),failure=error);self.assertEqual(value[0],status);self.assertNotIn('PRIVATE',str(value))
