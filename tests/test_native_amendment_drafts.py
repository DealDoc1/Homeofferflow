"""Actual-handler amendment persistence, without provider or database requests."""
from copy import deepcopy
import json
from pathlib import Path
import subprocess
import unittest
from lib import native_amendment_answers as amendment
from tests import test_native_standalone_forms as existing
from tests import test_native_standalone_edit as edits
payload=existing.payload
from tests.test_native_listing_draft_api import NativeStore, ID, REQUEST, OTHER
from tests.test_txr1101_api import api, USER


class NativeAmendmentDraftTests(unittest.TestCase):
    setUp = edits.NativeStandaloneEditTests.setUp
    call = existing.NativeStandaloneTests.call
    read = existing.NativeStandaloneTests.read

    def base(self):
        self.store = NativeStore('TREC-39-11')
        return payload('TREC-39-11')

    def test_all_changes_create_recover_and_round_trip_actual_native_projection(self):
        fixtures=[]
        for selected in sorted(amendment.SECTIONS):
            with self.subTest(selected=selected):
                data=self.base();answers=data['answers'];answers.update(changes=[selected],priceCash='125,000.25',priceFinancing='374,999.75',
                    closingDate='2027-01-30',sellerExpense='0',settlementExpenses={'seller':{'type':'amount','value':'250.25'},'buyer':{'type':'percent','value':'0.125'}},
                    lenderRepairSeller='0',lenderRepairBuyer='100',optionFee='0',optionExtensionDate='2026-12-31',optionFeeCredited=False,
                    buyerApprovalDate='2026-12-30',otherModifications='Exact agreed facts.')
                status,result=self.call(data);self.assertEqual(status,201,result)
                self.assertEqual(self.call(data),(201,result));self.assertEqual(self.store.inserts,1)
                self.assertEqual(self.read(),(200,result));self.assertEqual(self.store.provider_creates,0);self.assertEqual(self.store.provider_sends,0)
                row=result['agreement'];fixtures.append(row);self.assertEqual(row['answers']['changes'],[selected])
                if selected=='sales_price':self.assertEqual(row['answers']['priceCash'],'125000.25')
                if selected!='option_extension':self.assertEqual(row['answers']['optionExtensionDate'],'');self.assertIs(row['answers']['optionFeeCredited'],False)
        script="""import fs from 'node:fs';import assert from 'node:assert/strict';
import {projectStandaloneDraft} from './mobile/src/api/standalone-form-drafts.mjs';
import {createSavedAmendmentInterviewModel} from './mobile/src/amendment/amendment-draft-answers.mjs';
for(const row of JSON.parse(fs.readFileSync(0,'utf8'))){const saved=projectStandaloneDraft(row,{userId:row.userId,agreementId:row.id});assert.deepEqual(saved,row);const model=createSavedAmendmentInterviewModel({agreement:saved,userId:row.userId});assert.deepEqual(model.collect(),{clientNames:saved.clientNames,...saved.answers});assert.equal(model.isDirty(),false);model.dispose();assert.throws(()=>model.getValues());}
"""
        result=subprocess.run(['node','--input-type=module','-e',script],input=json.dumps(fixtures),text=True,capture_output=True)
        self.assertEqual(result.returncode,0,result.stderr)

    def test_nested_authority_unknown_fields_and_wrong_types_cannot_write(self):
        for change in [{'settlementExpenses':{'seller':{'type':'amount','value':'100','userId':OTHER},'buyer':{'type':'','value':''}}},
                       {'settlementExpenses':{'seller':{'type':'','value':''},'buyer':{'type':'','value':''},'agent':{}}},
                       {'optionFeeCredited':'false'},{'changes':['unapproved']},{'amendmentReviewAcknowledgment':False}]:
            data=self.base();data['answers'].update(change);self.assertEqual(self.call(data)[0],400);self.assertEqual(self.store.inserts,0)

    def test_missing_selected_terms_and_reordered_party_projection_fail_closed(self):
        self.call(self.base());self.store.record['agreement_data'].pop('repairs_text');self.assertEqual(self.read()[0],503)
        self.call(self.base());self.store.record['client_names'].reverse();self.assertEqual(self.read()[0],503)

    def test_optimistic_update_keeps_one_id_and_original_fingerprint_and_stops_stale_edits(self):
        status,result=self.call(self.base());self.assertEqual(status,201)
        before=result['agreement'];request={'action':'update_native_standalone_draft','nativeStandaloneDraftVersion':1,'agreementId':ID,
            'expectedVersion':before['version'],'clientNames':before['clientNames'],'answers':deepcopy(before['answers'])}
        request['answers']['repairsText']='Updated agreed repairs — café 李.'
        status,result=self.call(request);self.assertEqual(status,200,result);row=result['agreement']
        self.assertEqual(row['id'],ID);self.assertEqual(row['creationFingerprint'],before['creationFingerprint']);self.assertEqual(self.store.inserts,1)
        self.assertEqual(self.call(request)[0],409);self.assertEqual(self.store.provider_sends,0)

    def test_source_change_signing_journal_reservation_or_missing_schema_cannot_edit(self):
        for condition,expected in [('source',400),('journal',403),('reserved',403),('schema',503)]:
            data=self.base();self.reserved=False
            status,result=self.call(data);self.assertEqual(status,201,result);row=result['agreement']
            request={'action':'update_native_standalone_draft','nativeStandaloneDraftVersion':1,'agreementId':ID,
                'expectedVersion':row['version'],'clientNames':row['clientNames'],'answers':row['answers']}
            if condition=='source':self.store.source['source_revision']='changed'
            elif condition=='journal':self.store.record['agreement_data']['_hof_signature_delivery']={}
            elif condition=='reserved':self.reserved=True
            else:self.reserved=None
            self.assertEqual(self.call(request)[0],expected)
            self.assertEqual([r for r in self.store.requests if r.method=='PATCH'],[])
