import base64
import copy
import hashlib
import io
import json
import unittest
from types import SimpleNamespace
from unittest.mock import Mock
from pypdf import PdfWriter
from lib.native_signed_disclosure import load_signed_disclosure
from lib.owned_packet_input import OwnedPacketConflict, owned_packet_input

OWNER='11111111-1111-4111-8111-111111111111'
OFFER='22222222-2222-4222-8222-222222222222'
DOC='33333333-3333-4333-8333-333333333333'


def pdf():
    writer=PdfWriter()
    for _ in range(4): writer.add_blank_page(width=612,height=792)
    output=io.BytesIO(); writer.write(output); return output.getvalue()


class NativeSignedDisclosureTests(unittest.TestCase):
    def setUp(self):
        self.raw=pdf(); self.sha=hashlib.sha256(self.raw).hexdigest()
        self.selection={'id':DOC,'sha256':self.sha}
        self.doc={'name':'Seller-disclosure-'+DOC+'.pdf','type':'seller_disclosure','size':len(self.raw),
            'mimeType':'application/pdf','base64':base64.b64encode(self.raw).decode(),
            'homeOfferFlowDisclosureReceipt':{'sourceDisclosureId':DOC,'sha256':self.sha}}
        self.result={'ok':True,'attachment':self.doc}
        self.client=Mock(); self.client.post.return_value=SimpleNamespace(status_code=200,content=b'fixture',json=lambda:self.result)
        self.offer={'financing':'cash','address':'123 QA Road','city':'Dallas','state':'TX','zip':'75201','buyer1':'QA Buyer',
            'purchaseSignedDisclosureId':DOC,'purchaseSignedDisclosureSha256':self.sha,'uploadedDocNames':[]}
        self.row={'id':OFFER,'user_id':OWNER,'status':'Draft','last_updated':'saved','offer_data':self.offer}
        self.payload={'offerId':OFFER,'expectedLastUpdated':'saved','expectedSignedDisclosure':self.selection,'uploadedDisclosureDocs':[]}

    def call(self):
        return load_signed_disclosure(self.selection,self.offer,'Bearer fictional-user-token',client=self.client)

    def test_reuses_fixed_authenticated_read_action_without_service_keys_redirects_or_client_urls(self):
        result=self.call(); self.assertEqual(base64.b64decode(result['base64']),self.raw)
        args,kw=self.client.post.call_args; self.assertEqual(args[0],'https://www.homeofferflow.com/api/signwell-status')
        self.assertFalse(kw['follow_redirects']); self.assertEqual(kw['timeout'],25)
        self.assertEqual(kw['json'],{'action':'prepare_purchase_disclosure','sellerDisclosureId':DOC,
            'property':{'address':'123 QA Road','city':'Dallas','state':'TX','zip':'75201'}})
        self.assertNotIn('buyer1',kw['json']['property']); self.assertNotIn('authorization',result)

    def test_changed_source_bytes_hash_or_metadata_never_become_a_signed_attachment(self):
        for change in ({'size':1},{'name':'other.pdf'},{'base64':'invalid'},{'type':'other'},
            {'homeOfferFlowDisclosureReceipt':{'sourceDisclosureId':OFFER,'sha256':self.sha}}):
            self.result={'ok':True,'attachment':{**self.doc,**change}}
            with self.assertRaises(OwnedPacketConflict): self.call()
        self.result={'ok':False,'attachment':self.doc}
        with self.assertRaises(OwnedPacketConflict): self.call()
        self.result={'ok':True,'attachment':self.doc}; self.selection['sha256']='a'*64
        with self.assertRaises(OwnedPacketConflict): self.call()

    def test_invalid_selection_and_auth_fail_before_dispatch_and_provider_failure_stays_unconfirmed(self):
        for selection in ({'id':'invalid','sha256':self.sha},{**self.selection,'url':'https://untrusted.invalid'}, {'id':DOC,'sha256':'bad'}):
            with self.assertRaises(ValueError): load_signed_disclosure(selection,self.offer,'Bearer fictional',client=self.client)
        self.client.post.assert_not_called()
        self.client.post.return_value=SimpleNamespace(status_code=403,content=b'private-provider-error')
        with self.assertRaises(OwnedPacketConflict) as error: self.call()
        self.assertNotIn('private-provider',str(error.exception))

    def test_saved_choice_appends_only_the_verified_server_artifact_and_preserves_saved_answers(self):
        original=copy.deepcopy(self.row); loader=Mock(return_value=self.call())
        offer,version=owned_packet_input(self.payload,OWNER,load=lambda *_:self.row,load_signed=loader)
        self.assertEqual(version,'saved'); self.assertEqual(self.row,original)
        self.assertEqual(offer['uploadedDisclosureDocs'],[self.doc]); loader.assert_called_once()
        self.assertNotIn('authorization',offer)

    def test_stale_ownership_version_selection_or_duplicate_disclosure_never_fetches_an_artifact(self):
        loader=Mock()
        for changes,error in (({'user_id':OFFER},PermissionError),({'last_updated':'new'},OwnedPacketConflict)):
            with self.assertRaises(error): owned_packet_input(self.payload,OWNER,load=lambda *_:{**self.row,**changes},load_signed=loader)
        for payload in ({**self.payload,'expectedSignedDisclosure':None},{**self.payload,'expectedSignedDisclosure':{'id':OFFER,'sha256':self.sha}}):
            with self.assertRaises(OwnedPacketConflict): owned_packet_input(payload,OWNER,load=lambda *_:self.row,load_signed=loader)
        self.offer['purchaseSellerDisclosureId']=DOC
        with self.assertRaises(OwnedPacketConflict): owned_packet_input(self.payload,OWNER,load=lambda *_:self.row,load_signed=loader)
        loader.assert_not_called()

    def test_a_client_receipt_or_forged_server_selection_cannot_bypass_owned_source_retrieval(self):
        self.offer['uploadedDocNames']=[self.doc['name']]
        with self.assertRaises(ValueError): owned_packet_input({**self.payload,'uploadedDisclosureDocs':[self.doc]},OWNER,load=lambda *_:self.row)
        self.offer['uploadedDocNames']=[]
        with self.assertRaises(OwnedPacketConflict): owned_packet_input(self.payload,OWNER,load=lambda *_:self.row)

    def test_other_clients_cannot_silently_omit_a_saved_signed_selection(self):
        from lib.production_adapter import validate_supported_offer
        for uploaded in ([], [{**self.doc,'homeOfferFlowDisclosureReceipt':{'sourceDisclosureId':OFFER,'sha256':self.sha}}]):
            with self.assertRaisesRegex(ValueError,'Re-select your saved signed disclosure'):
                validate_supported_offer({**self.offer,'uploadedDisclosureDocs':uploaded})
        validate_supported_offer({**self.offer,'uploadedDisclosureDocs':[self.doc]})
