import asyncio
from copy import deepcopy
import json
from pathlib import Path
import subprocess
import unittest
from unittest.mock import patch,AsyncMock
from tests.test_representation_draft_request import API,USER,SOURCE,REQUEST,Response

ROOT=Path(__file__).resolve().parents[1]

def node(script,data):
    result=subprocess.run(['node','--input-type=module','-e',script],cwd=ROOT,input=json.dumps(data,ensure_ascii=False),capture_output=True,text=True,timeout=20)
    if result.returncode:raise AssertionError((result.stdout+result.stderr)[:1200])
    return json.loads(result.stdout)

class NativeRepresentationInteropTests(unittest.IsolatedAsyncioTestCase):
    def native_body(self,code,changes=None,with_packet=False):
        answers={'clientNames':['QA Client 李'],'marketArea':'North Texas','termStart':'2026-12-08','termEnd':'2027-01-08',
                 'serviceLevel':'full_services','intermediary':'authorized','signerPlan':'clients_and_associate',
                 'compensation':{'purchasePercentage':'2.5','purchaseFlatFee':0},'clientAddress':'1 QA Road',
                 'clientCityStateZip':'Dallas TX 75001','clientPhone':'2145550123','clientEmail':'qa@example.test',
                 'retainerAmount':'0','retainerTreatment':'apply','protectionDays':'7','paymentCounty':'Dallas'}
        answers.update(changes or {})
        script="""import {readFileSync} from 'node:fs';
import {buildRepresentationCreate,representationDraftId} from './mobile/src/api/representation-drafts.mjs';
import {createRepresentationInterviewModel} from './mobile/src/representation/representation-interview-model.mjs';
import {uuidV5,packetOptions} from './mobile/tests/helpers/representation-fixtures.mjs';
const x=JSON.parse(readFileSync(0,'utf8'));const model=createRepresentationInterviewModel({formCode:x.code,userId:x.user,packetOptions:x.packet?packetOptions():null,initialValues:{...x.answers,...x.answers.compensation,clientOne:x.answers.clientNames[0],clientTwo:x.answers.clientNames[1]||''}});if(x.packet){model.set('includeInformationNotice',true);model.set('noticeConsumerRole','buyer');model.set('noticeAdditionalNotice',x.answers.noticeAdditionalNotice||'');model.set('noticeAcknowledgment',true);model.set('includeAgentIabs',true);}console.log(JSON.stringify({id:representationDraftId(x.user,x.request,uuidV5),body:buildRepresentationCreate(x.code,x.source,x.request,model.collect())}));"""
        return node(script,{'user':USER,'request':REQUEST,'source':SOURCE,'code':code,'answers':answers,'packet':with_packet})

    async def create(self,code,changes=None,with_packet=False):
        fixture=self.native_body(code,changes,with_packet);stored={};writes=[]
        async def get(query):
            if query.startswith('hof_brokerage_form_sources?'):
                if 'form_code=eq.TXR-1506' in query:return [{'id':'44444444-4444-4444-8444-444444444444','source_revision':'notice-v1'}]
                return [{'id':SOURCE,'brokerage_id':'source-host','source_revision':'2026-06-15'}]
            if query.startswith('hof_agent_documents?'):return [{'id':'55555555-5555-4555-8555-555555555555','user_id':USER,'document_type':'iabs','storage_bucket':'agent-documents','storage_path':USER+'/iabs.pdf','mime_type':'application/pdf','byte_size':100,'updated_at':'2026-12-08T12:00:00Z'}]
            self.assertIn('agent_user_id=eq.'+USER,query)
            return [deepcopy(stored['row'])] if stored else []
        async def post(url,*,headers,json):
            writes.append(deepcopy(json));stored['row']={**deepcopy(json),'created_at':'2026-12-08T12:00:00Z','updated_at':'2026-12-08T12:00:00Z'}
            return Response(201,[stored['row']])
        client=AsyncMock();client.__aenter__.return_value=client;client.post.side_effect=post
        with patch.object(API,'REPRESENTATION_PACKAGES_ENABLED',with_packet),patch.object(API,'_get',side_effect=get),patch.object(API.httpx,'AsyncClient',return_value=client):
            parser=API._create_txr_1507_draft if code=='TXR-1507' else API._create_txr_1501_draft
            first=await parser({'id':USER},fixture['body']);again=await parser({'id':USER},fixture['body'])
            self.assertEqual(first['id'],fixture['id']);self.assertEqual(again['id'],first['id']);self.assertEqual(len(writes),1)
            read=await API._owned_representation_source({'id':USER},first['id'])
        script="""import {readFileSync} from 'node:fs';import {projectRepresentationSource} from './mobile/src/api/representation-drafts.mjs';import {representationPacketMatches} from './mobile/src/representation/representation-packet-selection.mjs';const x=JSON.parse(readFileSync(0,'utf8'));const projected=projectRepresentationSource(x.row,{userId:x.user,agreementId:x.id,formCode:x.code});if(x.expectedPacket&&!representationPacketMatches(projected.documentPackage,x.expectedPacket))throw Error('Server packet selection does not match native request');console.log(JSON.stringify(projected));"""
        projected=node(script,{'row':read,'user':USER,'id':fixture['id'],'code':code,'expectedPacket':fixture['body'].get('documentPackage')})
        self.assertEqual(projected['userId'],USER);self.assertEqual(projected['clientNames'],['QA Client 李']);self.assertEqual(projected['sourceId'],SOURCE)
        if not changes:
            self.assertEqual(projected['answers']['purchase_flat_fee'],'0')
            self.assertEqual(projected['answers']['purchase_percentage'],'2.5')
        self.assertEqual(projected['status'],'draft')
        self.assertEqual(projected['answers']['market_area'],'North Texas')
        return projected
    async def test_actual_native_short_form_body_and_uuid_match_server_creation_and_owned_recovery(self):
        self.assertEqual((await self.create('TXR-1507'))['answers']['service_level'],'full_services')
    async def test_actual_native_long_form_body_and_uuid_match_server_creation_and_owned_recovery(self):
        self.assertEqual((await self.create('TXR-1501'))['answers']['client_email'],'qa@example.test')

    async def test_native_showing_only_zero_fee_uses_existing_server_hidden_term_exclusion(self):
        saved=await self.create('TXR-1507',{'serviceLevel':'showing_services','showingFee':0,'compensation':{'purchasePercentage':'invalid hidden value'},'intermediary':'stale hidden value'})
        self.assertEqual(saved['answers']['showing_fee'],'0');self.assertEqual(saved['answers']['intermediary'],'')
        self.assertNotIn('purchase_percentage',saved['answers'])

    async def test_actual_server_business_errors_map_to_native_questions_without_network_or_writes(self):
        cases=[]
        for code in ['TXR-1507','TXR-1501']:
            base=self.native_body(code)['body']
            edits=[({'termEnd':'2026-01-01'},'terms','termEnd'),
                   ({'clientNames':['Same client','Same client']},'clients','clientTwo'),
                   ({'marketArea':'x'*801},'terms','marketArea'),
                   ({'intermediary':''},'signers','intermediary'),
                   ({'signerPlan':''},'signers','signerPlan'),
                   ({'compensation':{}},'compensation','purchasePercentage')]
            for field in ['purchasePercentage','leaseOneMonthPercentage','leaseTotalRentsPercentage']:
                for value in ['101','bad']:
                    edits.append(({'compensation':{field:value}},'compensation',field))
            for field in ['purchaseFlatFee','leaseFlatFee']:
                edits.append(({'compensation':{field:'1.234'}},'compensation',field))
            if code=='TXR-1501':
                edits.extend([({'retainerAmount':'1.234'},'compensation','retainerAmount'),
                              ({'retainerTreatment':''},'compensation','retainerTreatment'),
                              ({'protectionDays':'0'},'compensation','protectionDays'),
                              ({'clientEmail':'bad'},'clients','clientEmail')])
            else:
                edits.extend([({'serviceLevel':'showing_services','showingFee':''},'services','showingFee'),
                              ({'serviceLevel':'showing_services','showingFee':'1.234'},'services','showingFee')])
            parser=API._parse_txr_1507_draft if code=='TXR-1507' else API._parse_txr_1501_draft
            for changes,step,field in edits:
                with self.subTest(code=code,changes=changes):
                    try:parser({**deepcopy(base),**changes})
                    except ValueError as error:cases.append({'message':str(error),'step':step,'field':field})
                    else:self.fail('Fixture was not rejected by the authoritative parser')
        result=node("""import {readFileSync} from 'node:fs';
import {representationValidationError,representationValidationFeedback} from './mobile/src/representation/representation-validation-feedback.mjs';
const cases=JSON.parse(readFileSync(0,'utf8'));console.log(JSON.stringify(cases.map(item=>{const error=representationValidationError(item.message);const value=representationValidationFeedback(error?.validationKey);return {step:value?.stepId,fields:value?.fields,safe:error?.customerSafe};})));""",cases)
        self.assertEqual(len(result),len(cases))
        for case,value in zip(cases,result):
            with self.subTest(message=case['message']):
                self.assertEqual(value['step'],case['step']);self.assertIn(case['field'],value['fields']);self.assertTrue(value['safe'])

    async def test_actual_native_packet_choices_survive_server_snapshot_idempotency_owned_read_and_native_projection(self):
        for code in ['TXR-1507','TXR-1501']:
            projected=await self.create(code,{'noticeAdditionalNotice':'  QA\u001c notice\n 李  '},with_packet=True)
            self.assertTrue(projected['documentPackage']['includeAgentIabs'])
            self.assertEqual(projected['documentPackage']['informationNotice']['additionalNotice'],'QA notice 李')
            self.assertEqual(projected['documentPackage']['informationNotice']['expectedSourceRevision'],'notice-v1')
            self.assertEqual(projected['documentPackage']['expectedIabs']['updatedAt'],'2026-12-08T12:00:00Z')
