"""Real native JS -> loopback HTTP -> production handler/renderer contract.

Auth, database, accounting and provider services are explicit fixture boundaries.
No credentials, actual service calls, hosted acceptance or device claims.
"""
import copy
from contextlib import ExitStack, redirect_stdout
import importlib.util
from io import StringIO,BytesIO
import hashlib
from pypdf import PdfReader
import json
from pathlib import Path
from http.server import ThreadingHTTPServer
import subprocess
import threading
from types import SimpleNamespace
import unittest
from unittest.mock import patch
from reportlab import rl_config
from tests.test_controlled_launch import configure_local_forms
from lib.purchase_signing_qa import qa_offer

ROOT=Path(__file__).resolve().parents[1]
OWNER='11111111-1111-4111-8111-111111111111'
OTHER='44444444-4444-4444-8444-444444444444'
OFFER='22222222-2222-4222-8222-222222222222'
DOC='33333333-3333-4333-8333-333333333333'
V1='2026-12-10T12:00:00Z';V2='2026-12-10T12:01:00Z';V3='2026-12-10T12:02:00Z'


class NativeOfferHttpTransportTests(unittest.TestCase):
    def run_case(self,scenario):
        spec=importlib.util.spec_from_file_location('native_http_transport_'+scenario,ROOT/'api/fill-pdf.py')
        api=importlib.util.module_from_spec(spec);spec.loader.exec_module(api);configure_local_forms()
        answers=qa_offer()
        if scenario=='four_party':
            answers.update(buyer2='QA Buyer Two',buyer2Email='qa-two@example.test',seller='QA Seller One and QA Seller Two',
                seller1Name='QA Seller One',seller1Email='qa-seller-one@example.test',seller2Name='QA Seller Two',seller2Email='qa-seller-two@example.test',
                possession='sellerTemporaryLease',sellerTemporaryLease='yes',sellerTemporaryLeaseTerminationDate='2026-12-15',
                sellerTemporaryLeaseRentPerDay='125',sellerTemporaryLeaseDeposit='1000',sellerTemporaryLeaseHoldoverPerDay='300')
        if scenario=='unicode':answers.update(agentName='Élodie Hernández '*65,agentEmail='long'*70+'@example.test')
        row={'id':OFFER,'user_id':OWNER,'status':'Draft','last_updated':V1,'offer_data':answers,'signwell_document_id':None,'generated_at':None}
        state={'reads':0,'generated':0,'provider':0,'requests':0,'pdfs':[]}
        response=lambda value,status=200:SimpleNamespace(status_code=status,json=lambda:copy.deepcopy(value))
        def get(url,**kwargs):
            self.assertTrue(url.startswith('https://native-fixture.invalid/'),'Unexpected external egress')
            if url.endswith('/auth/v1/user'):
                token=kwargs['headers'].get('Authorization');owner={'Bearer fixture-owner':OWNER,'Bearer fixture-other':OTHER}.get(token)
                return response({'id':owner} if owner else {},200 if owner else 401)
            self.assertTrue(url.endswith('/rest/v1/hof_offers'))
            state['reads']+=1
            if scenario=='stale' and state['reads']==3:row['last_updated']=V3
            params=kwargs['params'];self.assertEqual(params['id'],'eq.'+OFFER)
            return response([row] if params['user_id']=='eq.'+row['user_id'] else [])
        def render(offer,owner,customer_email='',*,expected_version):
            self.assertEqual(owner,OWNER);self.assertEqual(expected_version,V1)
            state['generated']+=1;pdf=api.fill_and_merge(offer)
            row.update(status='Generated',last_updated=V2,generated_at=V2,offer_data=copy.deepcopy(offer))
            return pdf,copy.deepcopy(row),{'status':'recorded'}
        original_render=api.fill_and_merge
        def render_pdf(offer):
            data=original_render(offer);state['pdfs'].append(data);return data
        original_signing=api.create_signwell_signature_request
        def signing(offer,pdf,*,record=None,user_id=None,disclosure_packet=None,describe_only=False):
            if describe_only:return original_signing(offer,pdf,record=record,user_id=user_id,disclosure_packet=disclosure_packet,describe_only=True)
            self.assertEqual(user_id,OWNER);self.assertEqual(record['id'],OFFER);self.assertTrue(pdf.startswith(b'%PDF-'))
            plan=original_signing(offer,b'',record=record,user_id=user_id,describe_only=True)
            self.assertTrue(plan['ok']);self.assertFalse(plan['applySigningOrder'])
            state['provider']+=1;row.update(signwell_document_id=DOC,last_updated=V3)
            if scenario=='unconfirmed':return {'ok':False,'document_id':DOC,'deliveryUnconfirmed':True}
            row['status']='Sent';return {'ok':True,'document_id':DOC,'delivery_state':'sent'}
        class Handler(api.handler):
            def log_message(self,*args):pass
            def do_POST(self):
                state['requests']+=1
                return super().do_POST()
        with ExitStack() as stack:
            stack.enter_context(patch.object(api,'SUPABASE_URL','https://native-fixture.invalid'))
            stack.enter_context(patch.object(api,'SUPABASE_SERVICE_ROLE_KEY','fixture-only'))
            stack.enter_context(patch.object(api.httpx,'get',side_effect=get))
            stack.enter_context(patch.object(api.httpx,'post',side_effect=AssertionError('No live provider requests')))
            stack.enter_context(patch.object(api.httpx,'patch',side_effect=AssertionError('No live database writes')))
            stack.enter_context(patch.object(api,'fill_and_merge',side_effect=render_pdf))
            stack.enter_context(patch.object(api,'render_subscribed_packet',side_effect=render))
            stack.enter_context(patch.object(api,'create_signwell_signature_request',side_effect=signing))
            stack.enter_context(patch.object(rl_config,'invariant',1))
            server=ThreadingHTTPServer(('127.0.0.1',0),Handler)
            thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start()
            try:
                with redirect_stdout(StringIO()):
                    result=subprocess.run(['node',str(ROOT/'tests/native_offer_http_transport.runtime.mjs'),f'http://127.0.0.1:{server.server_port}',scenario,'4' if scenario=='four_party' else '1'],cwd=ROOT,capture_output=True,text=True,timeout=25)
                self.assertEqual(result.returncode,0,result.stderr)
                report=json.loads(result.stdout.strip());self.assertEqual(report['scenario'],scenario)
                if 'preparedSha256' in report:
                    prepared,printed=state['pdfs'][:2]
                    self.assertEqual(report['preparedSha256'],hashlib.sha256(prepared).hexdigest())
                    self.assertEqual(report['printedSha256'],hashlib.sha256(printed).hexdigest())
                    # PDF IDs may differ across renders. Compare actual page programs,
                    # text, geometry and metadata rather than those internal IDs.
                    a,b=(PdfReader(BytesIO(value)) for value in (prepared,printed))
                    self.assertEqual(len(a.pages),len(b.pages))
                    self.assertEqual(a.metadata,b.metadata)
                    for first,second in zip(a.pages,b.pages):
                        self.assertEqual(first.get_contents().get_data(),second.get_contents().get_data())
                        self.assertEqual(first.extract_text(),second.extract_text())
                        self.assertEqual(list(first.mediabox),list(second.mediabox))
                if scenario in {'foreign','expired','forged'}:self.assertEqual((state['generated'],state['provider']),(0,0))
                elif scenario in {'stale','fingerprint'}:self.assertEqual((state['generated'],state['provider']),(1,0))
                else:self.assertEqual((state['generated'],state['provider']),(1,1));self.assertEqual(row['signwell_document_id'],DOC)
                return report
            finally:server.shutdown();server.server_close();thread.join(timeout=3)

    def test_native_prepare_review_original_pdf_and_same_record_delivery_roundtrip(self):
        for scenario in ('ordinary','four_party','unicode'):
            with self.subTest(scenario=scenario):self.run_case(scenario)

    def test_native_stale_version_and_changed_fingerprint_cannot_print_or_send(self):
        for scenario in ('stale','fingerprint'):
            with self.subTest(scenario=scenario):self.run_case(scenario)

    def test_foreign_or_expired_account_never_prepares_a_packet(self):
        for scenario in ('foreign','expired'):
            with self.subTest(scenario=scenario):self.run_case(scenario)

    def test_native_unconfirmed_send_never_automatically_repeats(self):self.run_case('unconfirmed')

    def test_forged_client_terms_are_rejected_before_generation(self):self.run_case('forged')
