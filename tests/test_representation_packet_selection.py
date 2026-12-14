"""Optional source-bound packets; all storage/provider interactions are fixtures."""
import asyncio
import base64
from contextlib import ExitStack
from copy import deepcopy
from io import BytesIO
from types import SimpleNamespace
import unittest
from unittest.mock import AsyncMock, patch

from pypdf import PdfReader
from reportlab.pdfgen.canvas import Canvas
from lib import representation_packet_selection as selection
from tests.test_representation_draft_request import API,USER,SOURCE,REQUEST,payload
from tests import test_representation_draft_request as drafts
from tests.test_txr_render_send_snapshot import RenderSendFixture,MODULE,USER as SEND_USER,RECORD_ID

NOTICE='44444444-4444-4444-8444-444444444444'
IABS='55555555-5555-4555-8555-555555555555'

def choice(notice=True,iabs=True):
    return {'version':1,'includeAgentIabs':iabs,'informationNotice':{
        'formSourceId':NOTICE,'consumerRole':'buyer','additionalNotice':'','noticeAcknowledgment':True} if notice else None}

def stored(role='associate',notice=True,iabs=True):
    value={'version':1,'include_agent_iabs':iabs,'documents':[]}
    if notice:value['documents']=[{'form_code':'TXR-1506','form_source_id':NOTICE,'source_revision':'QA-notice-v1',
        'consumer_role':'buyer','additional_notice':'','notice_acknowledgment':True,'signer_plan':'consumers_and_'+role,
        'signing_map_revision':MODULE.TXR_SIGNING_MAP_REVISIONS['TXR-1506']}]
    if iabs:value.update(iabs_profile_document_id=IABS,iabs_profile_updated_at='2026-12-08T12:00:00Z')
    return value

def pdf(label,pages=1):
    stream=BytesIO();canvas=Canvas(stream,pagesize=(612,792),pageCompression=0,invariant=1)
    for number in range(pages):canvas.drawString(36,760,f'{label} {number+1}');canvas.showPage()
    canvas.save();return stream.getvalue()

class SelectionRulesTests(unittest.TestCase):
    def test_public_shape_is_explicit_and_excludes_authority_storage_recipients_and_inferred_terms(self):
        self.assertEqual(selection.selection(choice()),choice())
        bad=[None,{},dict(choice(),version=True),dict(choice(),includeAgentIabs=1),dict(choice(),storage_path='private')]
        for extra in [{'consumerRole':[]},{'consumerRole':'seller'},{'noticeAcknowledgment':False},{'formSourceId':'bad'},{'signerPlan':'broker'},{'additionalNotice':{}}]:
            value=choice();value['informationNotice'].update(extra);bad.append(value)
        for value in bad:
            with self.subTest(value=value),self.assertRaises(ValueError):selection.selection(value)
    def test_stored_shape_rejects_injected_urls_unversioned_sources_and_wrong_notice(self):
        for alter in [lambda p:p.update(storage_path='private'),lambda p:p.update(version=0),lambda p:p.pop('iabs_profile_updated_at'),lambda p:p['documents'][0].update(form_code='TXR-1508'),lambda p:p['documents'][0].pop('signing_map_revision')]:
            value=stored();alter(value)
            with self.assertRaises(ValueError):selection.stored(value)

class PacketCreationTests(unittest.IsolatedAsyncioTestCase):
    async def test_packet_capability_is_advertised_only_when_the_candidate_is_explicitly_enabled(self):
        rows=[{'id':SOURCE,'form_code':'TXR-1507','source_revision':'QA-v1','status':'approved','authorization_attested':True}]
        with patch.object(API,'_get',AsyncMock(return_value=rows)):
            enabled=await API._brokerage_form_sources_payload({'id':USER},approved_only=True)
            self.assertEqual(enabled['representationPackageVersion'],1)
            with patch.object(API,'REPRESENTATION_PACKAGES_ENABLED',False):
                disabled=await API._brokerage_form_sources_payload({'id':USER},approved_only=True)
            self.assertNotIn('representationPackageVersion',disabled)
            self.assertEqual(disabled['representationDraftRequestVersion'],1)
    async def asyncSetUp(self):
        await drafts.RepresentationDraftRequestTests.asyncSetUp(self)
        enabled=patch.object(API,"REPRESENTATION_PACKAGES_ENABLED",True);enabled.start();self.addCleanup(enabled.stop)
        original=API._get;self.notice_revision='QA-notice-v1';self.notice_available=True
        self.iabs={'id':IABS,'user_id':USER,'document_type':'iabs','storage_bucket':'agent-documents',
            'storage_path':USER+'/iabs.pdf','mime_type':'application/pdf','byte_size':100,'updated_at':'2026-12-08T12:00:00Z'}
        async def get(query):
            if query.startswith('hof_brokerage_form_sources?') and 'form_code=eq.TXR-1506' in query:
                self.assertIn('status=eq.approved&authorization_attested=is.true',query)
                return [{'id':NOTICE,'source_revision':self.notice_revision}] if self.notice_available else []
            if query.startswith('hof_agent_documents?'):
                self.assertIn('user_id=eq.'+USER,query);return [deepcopy(self.iabs)]
            return await original(query)
        p=patch.object(API,'_get',side_effect=get);p.start();self.addCleanup(p.stop)
    async def test_selected_notice_and_iabs_expected_versions_are_checked_before_any_insert(self):
        for defect in ['notice','iabs','id']:
            selected=choice();selected['informationNotice']['expectedSourceRevision']='QA-notice-v1'
            selected['expectedIabs']={'documentId':IABS,'updatedAt':self.iabs['updated_at']}
            if defect=='notice':selected['informationNotice']['expectedSourceRevision']='old-revision'
            if defect=='iabs':selected['expectedIabs']['updatedAt']='old-version'
            if defect=='id':selected['expectedIabs']['documentId']=NOTICE
            with self.subTest(defect=defect),self.assertRaises(ValueError):await API._create_txr_1507_draft({'id':USER},{**payload(),'documentPackage':selected})
        self.assertEqual(self.posts,[])

    async def test_selection_resolves_notice_and_owned_iabs_snapshot_and_lost_response_retry_inserts_once(self):
        data={**payload(),'documentPackage':choice()};first=await API._create_txr_1507_draft({'id':USER},data)
        package=first['agreement_data']['document_package'];self.assertEqual(package,stored());self.assertNotIn('storage_path',str(package))
        again=await API._create_txr_1507_draft({'id':USER},data);self.assertEqual(first['id'],again['id']);self.assertEqual(len(self.posts),1)
        self.iabs['updated_at']='2026-12-08T12:01:00Z'
        with self.assertRaisesRegex(ValueError,'already saved a different'):await API._create_txr_1507_draft({'id':USER},data)
        self.assertEqual(len(self.posts),1)
    async def test_unavailable_notice_wrong_owner_iabs_or_missing_request_never_inserts(self):
        for mode in ['notice','owner','request']:
            self.notice_available=mode!='notice';self.iabs['user_id']='other' if mode=='owner' else USER
            data={**payload(),'documentPackage':choice()}
            if mode=='request':data.pop('requestId')
            with self.subTest(mode=mode),self.assertRaises(ValueError):await API._create_txr_1507_draft({'id':USER},data)
        self.assertEqual(self.posts,[])
    async def test_no_selection_preserves_legacy_shape_and_notice_signer_is_derived_from_agreement(self):
        first=await API._create_txr_1507_draft({'id':USER},payload());self.assertNotIn('document_package',first['agreement_data'])
        data={**payload(),'requestId':'66666666-6666-4666-8666-666666666666','signerPlan':'clients_and_broker','documentPackage':choice(iabs=False)}
        row=await API._create_txr_1507_draft({'id':USER},data);self.assertEqual(row['agreement_data']['document_package']['documents'][0]['signer_plan'],'consumers_and_broker')

class PacketFixture(RenderSendFixture):
    def __init__(self,test,code='TXR-1507',role='associate',count=2,long=False,notice=True,iabs=True):
        super().__init__(test,code,role,count,long)
        self.row['agreement_data']['document_package']=stored(role,notice,iabs)
        if long:
            self.row['client_names']=['QA José '+('Long family name '*8)+str(n) for n in range(count)]
            self.row['agreement_data']['document_package']['documents'][0]['additional_notice']='Consumer notice details. '*35
            self.recipients=MODULE._txr_signwell_recipients(self.row,self.emails,self.broker,{'email':SEND_USER['email'],'name':self.profile['agent_name']})
        self.notice_source={'id':NOTICE,'source_revision':'QA-notice-v1','storage_bucket':'private','storage_path':'notice.pdf'}
        self.notice_bytes=pdf('QA GENERAL INFORMATION SOURCE',6);self.iabs_bytes=pdf('QA IABS A')
        self.iabs={'id':IABS,'user_id':SEND_USER['id'],'document_type':'iabs','storage_bucket':'agent-documents',
            'storage_path':SEND_USER['id']+'/iabs.pdf','mime_type':'application/pdf','byte_size':len(self.iabs_bytes),'updated_at':'2026-12-08T12:00:00Z'}
        self.notice_available=True
    async def lookup(self,path):
        if path.startswith('hof_brokerage_form_sources?') and 'form_code=eq.TXR-1506' in path:
            self.test.assertIn('status=eq.approved&authorization_attested=is.true',path);return [deepcopy(self.notice_source)] if self.notice_available else []
        if path.startswith('hof_agent_documents?'):
            self.test.assertIn('user_id=eq.'+SEND_USER['id'],path);return [deepcopy(self.iabs)]
        return await super().lookup(path)
    async def get(self,url,**kwargs):
        if url.endswith('/private/notice.pdf'):return SimpleNamespace(status_code=200,content=self.notice_bytes)
        if url.endswith('/agent-documents/'+SEND_USER['id']+'/iabs.pdf'):return SimpleNamespace(status_code=200,content=self.iabs_bytes)
        return await super().get(url,**kwargs)
    def offline(self):
        stack=ExitStack()
        for name,value in [('REPRESENTATION_PACKAGES_ENABLED',True),('TXR_SIGNING_ENABLED',True),('SIGNWELL_ENABLED',True),('SIGNWELL_API_KEY','offline-test'),('_get',AsyncMock(side_effect=self.lookup)),('_get_optional',AsyncMock(return_value=[self.profile]))]:stack.enter_context(patch.object(MODULE,name,value))
        factory=stack.enter_context(patch.object(MODULE.httpx,'AsyncClient'));factory.return_value.__aenter__.return_value=self.client
        return stack
    def render(self,signing=False):
        context={};result=asyncio.run(MODULE._render_representation_draft_preview(SEND_USER,RECORD_ID,for_signing=signing,fingerprint_context=context));return result,context
    def preview(self):return asyncio.run(MODULE._standalone_signing_recipient_preview(SEND_USER,RECORD_ID))
    def send(self,fingerprint=None):return asyncio.run(MODULE._send_txr_agreement_for_signature(SEND_USER,{'agreementId':RECORD_ID,'clientEmails':self.emails,'confirmedRecipients':self.recipients,'confirmedPacketFingerprint':fingerprint,'brokerSigner':self.broker_signer}))

class PacketCompositionTests(unittest.TestCase):
    def test_disabled_candidate_rejects_packet_creation_render_and_send_without_composer_or_provider_writes(self):
        f=PacketFixture(self)
        with f.offline(),patch.object(MODULE,'REPRESENTATION_PACKAGES_ENABLED',False):
            with self.assertRaises(PermissionError):f.render()
            with self.assertRaises(PermissionError):f.send('a'*64)
        self.assertIsNone(f.document);self.assertEqual(f.sends,0)
        with patch.object(API,'REPRESENTATION_PACKAGES_ENABLED',False),patch.object(API,'_get',AsyncMock()) as get:
            with self.assertRaises(PermissionError):asyncio.run(API._create_txr_1507_draft({'id':USER},{**payload(),'documentPackage':choice()}))
            get.assert_not_awaited()
    def test_real_render_and_tracked_send_use_same_documents_offset_fields_and_simultaneous_signers(self):
        for code,role,count in [('TXR-1507','associate',2),('TXR-1501','broker',1)]:
            with self.subTest(code=code,role=role,count=count):
                f=PacketFixture(self,code,role,count)
                with f.offline():
                    preview=f.preview();raw,context=f.render(signing=True)
                    self.assertEqual(preview['packetFingerprint'],MODULE._representation_packet_confirmation(SEND_USER,f.row,context))
                    self.assertEqual(preview['packet']['informationOnly'],['IABS']);self.assertEqual(preview['packet']['included'],[code,'TXR-1506','IABS'])
                    result=f.send(preview['packetFingerprint'])
                self.assertTrue(result['ok']);self.assertEqual(f.sends,1);self.assertFalse(f.document['apply_signing_order'])
                pages=PdfReader(BytesIO(base64.b64decode(f.document['files'][0]['file_base64']))).pages
                self.assertIn('QA IABS A',pages[-1].extract_text());self.assertEqual(len(pages),context['representation_package']['page_count'])
                fields=f.document['fields'][0];self.assertTrue(any(field['api_id'].startswith('txr1506_') for field in fields));self.assertTrue(all(field['page']<len(pages) for field in fields))
                self.assertEqual({field['recipient_id'] for field in fields},{r['id'] for r in f.recipients})
    def test_missing_review_or_changed_iabs_bytes_and_notice_revision_never_sends(self):
        for defect in ['missing','bytes','revision','map']:
            f=PacketFixture(self)
            with f.offline():
                preview=f.preview()
                if defect=='bytes':
                    replacement=pdf('QA IABS B');self.assertEqual(len(replacement),len(f.iabs_bytes));f.iabs_bytes=replacement
                if defect=='revision':f.notice_source['source_revision']='changed'
                if defect=='map':f.row['agreement_data']['document_package']['documents'][0]['signing_map_revision']='obsolete'
                with self.subTest(defect=defect),self.assertRaises(ValueError):f.send(None if defect=='missing' else preview['packetFingerprint'])
            self.assertEqual(f.sends,0);self.assertIsNone(f.document)
    def test_optional_notice_only_iabs_only_empty_and_legacy_packets_preserve_selected_contents(self):
        for notice,iabs in [(True,False),(False,True),(False,False)]:
            f=PacketFixture(self,notice=notice,iabs=iabs)
            with f.offline():raw,context=f.render()
            if notice or iabs:self.assertEqual(context['representation_package']['included_codes'],(['TXR-1506'] if notice else [])+(['IABS'] if iabs else []))
            else:self.assertNotIn('representation_package',context)
    def test_long_unicode_and_showing_branches_bind_notice_continuations_and_signer_plan(self):
        for code,role,count,long in [('TXR-1501','associate',2,True),('TXR-1507','broker',1,False)]:
            f=PacketFixture(self,code,role,count,long)
            if code=='TXR-1507':f.row['agreement_data'].update(service_level='showing_services',showing_fee='0',intermediary='')
            with f.offline():raw,context=f.render(signing=True);self.assertTrue(f.send(f.preview()['packetFingerprint'])['ok'])
            manifest=context['representation_package'];self.assertEqual(manifest['iabs_start_page'],manifest['related_end_page']+1)
            if long:self.assertGreater(manifest['related_end_page']-manifest['related_start_page']+1,6)
            self.assertEqual(manifest['field_count'],len(f.document['fields'][0]))
