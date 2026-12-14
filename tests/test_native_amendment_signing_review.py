"""Read-only actual amendment signing render and authenticated route checks."""
import asyncio
from copy import deepcopy
from io import BytesIO
import json
from pathlib import Path
from types import SimpleNamespace
import unittest
from unittest.mock import AsyncMock, patch

from pypdf import PdfReader
from lib import native_amendment_signing_review as review
from tests.test_native_standalone_forms import payload
from tests.test_txr1101_api import api, USER, SOURCE_ID
from tests.test_native_listing_draft_api import ID


class AmendmentSigningReviewTests(unittest.TestCase):
    def setUp(self):
        data=payload('TREC-39-11')
        parsed=api._parse_trec_39_11_draft({'formCode':'TREC-39-11','formSourceId':SOURCE_ID,**data['answers']})
        self.row={'id':ID,'agent_user_id':USER['id'],'form_code':'TREC-39-11','form_source_id':SOURCE_ID,
                  'source_revision':'06-15-26','updated_at':'2026-12-10T12:00:00Z','status':'draft',
                  'client_names':parsed['client_names'],'agreement_data':parsed['agreement_data']}
        self.source={'id':SOURCE_ID,'source_revision':'06-15-26','storage_bucket':'private','storage_path':'qa.pdf'}
        self.source_bytes=(Path(__file__).parent/'fixtures/trec_39_11_source.pdf').read_bytes()
        self.get=AsyncMock(side_effect=self.lookup)
        self.http=AsyncMock();self.http.__aenter__.return_value=self.http
        self.http.get.side_effect=self.download
        self.body={'action':'review_native_amendment_signing','nativeAmendmentSigningReviewVersion':1,
                   'agreementId':ID,'expectedAgreementVersion':self.row['updated_at']}
        self.edited=False

    async def lookup(self,query):
        if query.startswith('hof_standalone_agreements?'):
            self.assertIn('id=eq.'+ID,query);self.assertIn('agent_user_id=eq.'+USER['id'],query)
            self.assertIn('form_code=eq.TREC-39-11',query)
            return [deepcopy(self.row)]
        self.assertIn('status=eq.approved&authorization_attested=is.true',query)
        return [deepcopy(self.source)]

    async def download(self,*args,**kwargs):
        if self.edited:self.row['updated_at']='2026-12-10T13:00:00Z'
        return SimpleNamespace(status_code=200,content=self.source_bytes)

    def call(self,body=None):
        with patch.object(api,'_get',self.get),patch.object(api.httpx,'AsyncClient',return_value=self.http):
            return asyncio.run(review.review(USER,body or self.body,read_rows=api._get,
                parse=api._parse_trec_39_11_draft,render=api._render_owned_representation_agreement,
                resolve_recipients=api._standalone_signing_recipients,labels=api._standalone_signer_labels,
                fingerprint=api._representation_signing_review_fingerprint))

    def ready(self):
        self.body['clientEmails']=[f'qa{i}@example.test' for i in range(len(self.row['client_names']))]
        return self.call()

    def test_discovery_has_only_ordered_buyers_and_sellers_and_no_delivery_side_effect(self):
        result=self.call();self.assertFalse(result['readyForDelivery']);self.assertFalse(result['applySigningOrder'])
        self.assertEqual([r['label'] for r in result['recipients']],['Buyer 1','Seller 1'])
        self.assertTrue(all(r['email']=='' and r['emailEditable'] and not r['nameEditable'] for r in result['recipients']))
        self.assertEqual(result['packet']['included'],['TREC-39-11']);self.http.post.assert_not_called();self.http.patch.assert_not_called()

    def test_all_party_counts_and_unicode_preview_bind_exact_version_pdf_and_contacts(self):
        original=deepcopy(self.row)
        for buyers,sellers in [(1,1),(1,2),(2,1),(2,2)]:
            self.row=deepcopy(original)
            data=payload('TREC-39-11')['answers'];data.update(buyerNames=['Élodie QA 李','José QA'][:buyers],sellerNames=['Zoë QA','Seller Two'][:sellers])
            parsed=api._parse_trec_39_11_draft({'formCode':'TREC-39-11','formSourceId':SOURCE_ID,**data})
            self.row.update(client_names=parsed['client_names'],agreement_data=parsed['agreement_data'])
            result=self.ready();body={**self.body,'action':'preview_native_amendment_signing','confirmedPacketFingerprint':result['packetFingerprint']}
            pdf,headers=self.call(body)
            self.assertEqual(headers['X-HomeOfferFlow-Packet-Fingerprint'],result['packetFingerprint'])
            self.assertEqual(len(PdfReader(BytesIO(pdf)).pages),result['packet']['pageCount'])
            self.assertEqual([r['id'] for r in result['recipients']],[str(i+1) for i in range(buyers+sellers)])
            self.assertEqual([r['name'] for r in result['recipients']],self.row['client_names'])
            self.http.post.assert_not_called();self.http.patch.assert_not_called()

    def test_changed_contacts_or_fingerprint_cannot_return_reviewed_pdf(self):
        result=self.ready();body={**self.body,'action':'preview_native_amendment_signing','confirmedPacketFingerprint':result['packetFingerprint']}
        body['clientEmails']=['different@example.test',self.body['clientEmails'][1]]
        with self.assertRaises(ValueError):self.call(body)
        body['clientEmails']=self.body['clientEmails'];body['confirmedPacketFingerprint']='0'*64
        with self.assertRaises(ValueError):self.call(body)

    def test_changed_terms_source_bytes_and_recipient_identity_invalidate_prior_proof(self):
        original=deepcopy(self.row);result=self.ready()
        body={**self.body,'action':'preview_native_amendment_signing','confirmedPacketFingerprint':result['packetFingerprint']}
        self.row['agreement_data']['repairs_text']='Changed repairs at the same timestamp.'
        with self.assertRaises(ValueError):self.call(body)
        self.row=deepcopy(original);self.source_bytes+=b'\n% changed source bytes\n'
        with self.assertRaises(ValueError):self.call(body)
        self.http.post.assert_not_called();self.http.patch.assert_not_called()

    def test_resolver_cannot_add_an_agent_or_reorder_the_stored_parties(self):
        with patch.object(api,'_standalone_signing_recipients',AsyncMock(return_value=[{'id':'associate','name':'QA Agent','email':'agent@example.test'}])):
            with self.assertRaises(RuntimeError):self.call()
        self.http.get.assert_not_called()

    def test_invalid_contacts_authority_fields_and_protocol_never_render(self):
        for update in [{'clientEmails':[]},{'clientEmails':['same@example.test','SAME@example.test']},
                       {'clientEmails':['invalid','qa@example.test']},{'clientEmails':[{},'qa@example.test']},
                       {'nativeAmendmentSigningReviewVersion':True},{'brokerSigner':{'name':'Uninvited'}},{'userId':USER['id']}]:
            with self.subTest(update=update),self.assertRaises(ValueError):self.call({**self.body,**update})
        self.http.get.assert_not_called()

    def test_owner_form_version_party_order_and_delivery_journal_fail_closed(self):
        original=deepcopy(self.row)
        for field,value in [('agent_user_id','other'),('form_code','TXR-1507'),('updated_at','2026-12-10T13:00:00Z'),
                            ('signwell_document_id','qa-existing'),('status','sent')]:
            self.row=deepcopy(original);self.row[field]=value
            with self.subTest(field=field),self.assertRaises((RuntimeError,ValueError,PermissionError)):self.call()
        self.row=deepcopy(original);self.row['client_names'].reverse()
        with self.assertRaises(RuntimeError):self.call()
        self.row=deepcopy(original);self.row['agreement_data']['_hof_signature_delivery']={}
        with self.assertRaises(PermissionError):self.call()
        self.http.get.assert_not_called()

    def test_source_revision_change_and_edit_during_render_refuse_review(self):
        self.source['source_revision']='different'
        with self.assertRaises(ValueError):self.call()
        self.source['source_revision']='06-15-26';self.edited=True
        with self.assertRaisesRegex(ValueError,'changed'):self.call()

    def test_preview_without_complete_contacts_or_unexpected_rows_is_unavailable(self):
        with self.assertRaises(ValueError):self.call({**self.body,'action':'preview_native_amendment_signing','confirmedPacketFingerprint':'a'*64})
        for rows in [[],[self.row,self.row],{}]:
            self.get.side_effect=None;self.get.return_value=rows
            with self.assertRaises(PermissionError):self.call()

    def test_actual_route_is_authenticated_and_returns_json_or_private_pdf(self):
        def invoke(body,user=USER):
            raw=json.dumps(body).encode();endpoint=api.handler.__new__(api.handler);endpoint.path='/api/admin-dashboard'
            endpoint.headers={'authorization':'Bearer fixture','Content-Length':str(len(raw))};endpoint.rfile=BytesIO(raw)
            with patch.object(api,'SUPABASE_URL','https://fixture.invalid'),patch.object(api,'SUPABASE_SERVICE_ROLE_KEY','fixture'),patch.object(api,'_verified_user',AsyncMock(return_value=user)),patch.object(api,'_get',self.get),patch.object(api.httpx,'AsyncClient',return_value=self.http),patch.object(api,'_json') as output,patch.object(api,'_pdf_response') as pdf:
                endpoint.do_POST();return output.call_args,pdf.call_args
        output,pdf=invoke(self.body);self.assertEqual(output.args[1],200);self.assertIsNone(pdf)
        self.body['clientEmails']=['qa0@example.test','qa1@example.test'];result=self.call()
        output,pdf=invoke({**self.body,'action':'preview_native_amendment_signing','confirmedPacketFingerprint':result['packetFingerprint']})
        self.assertIsNone(output);self.assertTrue(pdf.args[1].startswith(b'%PDF'))
        output,pdf=invoke(self.body,None);self.assertEqual(output.args[1],401);self.assertIsNone(pdf)
