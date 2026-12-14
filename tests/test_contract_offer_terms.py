"""PDF provenance, explicit term confirmation and shared scoring; no live model."""
from copy import deepcopy
from io import BytesIO
import hashlib
import json
from pathlib import Path
import subprocess
from types import SimpleNamespace
import unittest
from unittest.mock import Mock, patch

from lib import contract_ai_review as review, contract_offer_terms as terms
from tests.test_ai_review_server_endpoint import MODULE as api

OWNER='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
OTHER='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
KEY='fictional-server-'+('x'*40)
VALUES={'offerPrice':'400000','earnestMoney':'2000','optionDays':'7','optionFee':'250','financing':'conventional',
        'saleContingency':'yes','wantsConcessions':'yes','concessionAmount':'10000','appraisalAddendum':'additional',
        'titlePayer':'seller','titleAmendment':'i','survey':'sellerExisting','asIs':'repairs','possession':'sellerTemporaryLease','closingDate':'2040-02-01'}


def candidates(**updates):
    values={**VALUES,**updates}
    return [{'key':key,'value':values[key],'status':'observed','page':1} for key in terms.FIELDS]


def result():
    return {'form':'texas_resale','checks':[{'key':key,'status':'needs_review','page':1,'note':'Verify the original.'} for key in review.CHECK_LABELS],
            'offerTerms':candidates()}


def body(receipt,**changes):
    return {'action':'score_uploaded_terms','contractTermReviewVersion':1,'confirmed':True,'confirmationReceipt':receipt,
            'terms':deepcopy(VALUES),'asOf':'2040-01-01',**changes}


class ContractOfferTermsTests(unittest.TestCase):
    def issue(self,**kwargs):
        return terms.issue_review(OWNER,b'%PDF-fictional',terms.normalize_candidates(candidates(),12),KEY,**kwargs)

    def test_candidates_have_canonical_values_page_evidence_and_no_model_supplied_labels_or_scores(self):
        rows=candidates(offerPrice='$400,000.00',optionDays='007',optionFee='0')
        out=terms.normalize_candidates(rows,12)
        self.assertEqual([r['key'] for r in out],list(terms.FIELDS));self.assertEqual(out[0]['value'],'400000');self.assertEqual(out[2]['value'],'7');self.assertEqual(out[3]['value'],'0')
        self.assertEqual(out[0]['label'],'Offer price');self.assertNotIn('score',out[0])
        rows[0]={'key':'offerPrice','value':'','status':'not_visible','page':0}
        self.assertEqual(terms.normalize_candidates(rows,12)[0]['page'],None)

    def test_unknown_duplicate_uncited_or_ambiguous_values_cannot_masquerade_as_observed_terms(self):
        for defect in ('missing','duplicate','key','uncited','ambiguous','page','choice','number','label'):
            rows=candidates()
            if defect=='missing':rows.pop()
            if defect=='duplicate':rows[1]=rows[0]
            if defect=='key':rows[0]['key']='userId'
            if defect=='uncited':rows[0]['page']=0
            if defect=='ambiguous':rows[0]['status']='needs_review'
            if defect=='page':rows[0]['page']=13
            if defect=='choice':rows[4]['value']='preferred'
            if defect=='number':rows[0]['value']='Infinity'
            if defect=='label':rows[0]['label']='Untrusted'
            with self.subTest(defect=defect),self.assertRaises(ValueError):terms.normalize_candidates(rows,12)

    def test_receipt_is_owner_pdf_and_candidate_bound_and_expires_without_exposing_terms_or_secrets(self):
        value=self.issue(now=1000);self.assertEqual(value['pdfSha256'],hashlib.sha256(b'%PDF-fictional').hexdigest())
        proof=terms.verify_review(OWNER,value['confirmationReceipt'],KEY,now=1001)
        self.assertEqual(proof['pdf'],value['pdfSha256']);self.assertNotIn('400000',json.dumps(proof));self.assertNotIn(KEY,json.dumps(value))
        for owner,receipt,key,now in [(OTHER,value['confirmationReceipt'],KEY,1001),(OWNER,value['confirmationReceipt']+'a',KEY,1001),
                                      (OWNER,value['confirmationReceipt'],KEY+'different',1001),(OWNER,value['confirmationReceipt'],KEY,8200),
                                      (OWNER,value['confirmationReceipt'],KEY,999)]:
            with self.assertRaises(ValueError):terms.verify_review(owner,receipt,key,now=now)

    def test_real_shared_rules_score_confirmed_pdf_terms_and_changes_have_the_same_effect(self):
        request=body(self.issue(now=1000)['confirmationReceipt'])
        weak=terms.score_confirmed(OWNER,request,KEY,api._rules_fallback,now=1001)
        expected=api._rules_fallback(VALUES,{},as_of='2040-01-01')
        self.assertEqual(weak['score'],expected['score']);self.assertEqual(weak['basis'],'confirmed_uploaded_terms');self.assertEqual(weak['marketMode'],'terms_only');self.assertNotIn('marketFit',weak)
        request['terms'].update(financing='cash',saleContingency='no',wantsConcessions='no',concessionAmount='0',appraisalAddendum='none')
        strong=terms.score_confirmed(OWNER,request,KEY,api._rules_fallback,now=1001)
        self.assertGreater(strong['score'],weak['score']);self.assertEqual(VALUES['financing'],'conventional')

    def test_unfilled_terms_return_no_number_and_never_invent_absence_or_zero(self):
        request=body(self.issue(now=1000)['confirmationReceipt']);request['terms']['titleAmendment']=''
        rules=Mock()
        value=terms.score_confirmed(OWNER,request,KEY,rules,now=1001)
        self.assertFalse(value['ready']);self.assertIsNone(value['score']);self.assertEqual(value['missingTerms'],['titleAmendment']);rules.assert_not_called()

    def test_confirmation_authority_and_cross_field_consistency_are_required_before_scoring(self):
        original=body(self.issue(now=1000)['confirmationReceipt'])
        for changes in [{'confirmed':False},{'confirmed':'true'},{'contractTermReviewVersion':True},{'userId':OTHER},
                        {'asOf':'2040-02-01'},{'asOf':'2040-02-31'},{'terms':{**VALUES,'owner':OTHER}},
                        {'terms':{**VALUES,'wantsConcessions':'no','concessionAmount':'1000'}}]:
            with self.subTest(changes=changes),self.assertRaises(ValueError):terms.score_confirmed(OWNER,{**original,**changes},KEY,api._rules_fallback,now=1001)

    def test_explicit_zero_option_period_is_preserved_in_both_scoring_paths_not_treated_as_missing(self):
        data={**VALUES,'optionDays':'0','optionFee':'0'}
        value=api._rules_fallback(data,{},as_of='2040-01-01')
        self.assertTrue(any('zero-day' in s for s in value['strengths']));self.assertFalse(any('Option fee is missing' in s or 'Option period days are missing' in s for s in value['risks']))
        missing=api._rules_fallback({**data,'optionDays':''},{},as_of='2040-01-01')
        self.assertGreater(value['score'],missing['score']);self.assertLess(value['components']['buyerProtection'],missing['components']['buyerProtection'])
        script="""const fs=require('node:fs'),vm=require('node:vm');const html=fs.readFileSync('index.html','utf8');const a=html.indexOf('  function scoreOfferV9('),b=html.indexOf('  window.buildAiOfferReviewPayload',a);const context={money:v=>Number(v||0),pct:(n,d)=>d?100*n/d:0,clamp:n=>Math.max(1,Math.min(100,Math.round(n))),daysUntil:()=>31};vm.createContext(context);vm.runInContext(html.slice(a,b),context);const input=JSON.parse(fs.readFileSync(0,'utf8'));const score=context.scoreOfferV9(input);if(!score.strengths.some(s=>s.includes('zero-day')))throw Error('Explicit zero lost');if(score.risks.some(s=>s.includes('Option fee is missing')))throw Error('Zero misclassified');"""
        ran=subprocess.run(['node','-e',script],cwd=Path(__file__).resolve().parents[1],input=json.dumps(data),capture_output=True,text=True)
        self.assertEqual(ran.returncode,0,ran.stderr)

    def test_choices_match_actual_site_controls_and_do_not_add_a_parallel_business_vocabulary(self):
        from html.parser import HTMLParser
        class Controls(HTMLParser):
            def __init__(self):
                super().__init__()
                self.choices = {}
                self.selected = None
            def handle_starttag(self, tag, attrs):
                attrs = dict(attrs)
                if tag == 'select':
                    self.selected = attrs.get('name') or attrs.get('id')
                elif tag == 'input' and attrs.get('type') == 'radio':
                    key = attrs.get('name') or attrs.get('id')
                    self.choices.setdefault(key, set()).add(attrs.get('value', ''))
                elif tag == 'option' and self.selected and attrs.get('value'):
                    self.choices.setdefault(self.selected, set()).add(attrs['value'])
            def handle_endtag(self, tag):
                if tag == 'select':
                    self.selected = None
        parser = Controls()
        parser.feed((Path(__file__).resolve().parents[1] / 'index.html').read_text())
        controls = parser.choices
        for key,spec in terms.FIELDS.items():
            if spec['type']=='choice':self.assertEqual(set(spec['choices']),set(controls[key]),key)



class ContractTermProviderTests(unittest.TestCase):
    def response(self,value):
        response=Mock();response.json.return_value=value;return response

    def test_versioned_single_generation_extracts_terms_and_counts_the_exact_larger_schema_without_model_scores(self):
        generated={'candidates':[{'finishReason':'STOP','content':{'parts':[{'text':json.dumps({**result(),'score':100})}]}}]}
        with patch.object(review.httpx,'post',side_effect=[self.response({'totalTokens':12345}),self.response(generated)]) as post:
            value=review.review_pdf(b'%PDF-fictional',12,api_key='fictional',include_offer_terms=True)
        self.assertEqual(post.call_count,2);self.assertNotIn('score',value);self.assertEqual(len(value['offerTerms']),15)
        packet=post.call_args_list[1].kwargs['json'];count=post.call_args_list[0].kwargs['json']['generateContentRequest']
        self.assertEqual({k:v for k,v in count.items() if k!='model'},packet);self.assertEqual(packet['generationConfig']['maxOutputTokens'],3200)
        self.assertNotIn('offerTerms',review.RESPONSE_SCHEMA['properties']);self.assertIn('Never assign a score',packet['systemInstruction']['parts'][0]['text'])

    def test_missing_candidate_or_unsupported_pdf_terms_fail_closed(self):
        for payload in [{**result(),'offerTerms':[]},{'form':'unsupported','checks':[],'offerTerms':candidates()}]:
            generated={'candidates':[{'finishReason':'STOP','content':{'parts':[{'text':json.dumps(payload)}]}}]}
            with patch.object(review.httpx,'post',side_effect=[self.response({'totalTokens':123}),self.response(generated)]),self.assertRaises(ValueError):
                review.review_pdf(b'%PDF-fictional',12,api_key='fictional',include_offer_terms=True)


class ContractTermRouteTests(unittest.TestCase):
    def call(self,data,*,owner=OWNER,enabled=True):
        raw=json.dumps(data).encode();request=SimpleNamespace(path='/api/ai-offer-review?mode=contract-review',headers={'Content-Type':'application/json','Content-Length':str(len(raw)),'Authorization':'Bearer fixture','X-HOF-Contract-Consent':'true'},rfile=BytesIO(raw))
        with patch.dict(api.os.environ,{'ENABLE_GEMINI_CONTRACT_TERM_REVIEW':str(enabled).lower(),'ENABLE_GEMINI_CONTRACT_LARGE_UPLOADS':'false'}),patch.object(api,'SUPABASE_SERVICE_ROLE_KEY',KEY),patch.object(api,'_contract_review_enabled',return_value=True),patch.object(api,'_verified_user',return_value={'id':owner}),patch.object(api,'_contract_review_role',return_value=True),patch.object(api,'_json_response') as output,patch.object(api,'_contract_upload_store') as storage,patch.object(api,'_contract_review_allowance') as quota,patch.object(review,'review_pdf') as provider:
            api.handler.do_POST(request)
        storage.assert_not_called();quota.assert_not_called();provider.assert_not_called()
        return output.call_args.args[1:]

    def test_confirmed_score_action_uses_no_model_quota_storage_or_transaction_write(self):
        normalized=terms.normalize_candidates(candidates(),12);receipt=terms.issue_review(OWNER,b'%PDF-fictional',normalized,KEY)
        status,value=self.call(body(receipt['confirmationReceipt']));self.assertEqual(status,200);self.assertTrue(value['ready']);self.assertEqual(value['pdfSha256'],receipt['pdfSha256'])
        self.assertEqual(self.call(body(receipt['confirmationReceipt']),owner=OTHER)[0],400)
        self.assertEqual(self.call(body(receipt['confirmationReceipt']),enabled=False)[0],503)

    def test_actual_review_wrapper_binds_pdf_and_owner_only_when_opted_in(self):
        normalized=terms.normalize_candidates(candidates(),12)
        with patch.dict(api.os.environ,{'ENABLE_GEMINI_CONTRACT_TERM_REVIEW':'true'}),patch.object(api,'SUPABASE_SERVICE_ROLE_KEY',KEY),patch.object(review,'review_pdf',return_value={'form':'texas_resale','pageCount':12,'checks':[],'offerTerms':normalized}) as provider:
            value=api._review_contract_pdf(OWNER,b'%PDF-fictional',12,include_offer_terms=True,api_key='fictional')
        self.assertTrue(provider.call_args.kwargs['include_offer_terms']);self.assertEqual(value['contractTermReviewVersion'],1)
        proof=terms.verify_review(OWNER,value['termReview']['confirmationReceipt'],KEY);self.assertEqual(proof['pdf'],hashlib.sha256(b'%PDF-fictional').hexdigest())

class ContractTermEndToEndRouteTests(unittest.TestCase):
    def test_actual_raw_review_returns_owner_pdf_proof_and_confirmed_score_without_an_extra_generation(self):
        source=b'%PDF-fictional'
        request=SimpleNamespace(path='/api/ai-offer-review?mode=contract-review',headers={'Content-Type':'application/pdf','Content-Length':str(len(source)),'Authorization':'Bearer fixture','X-HOF-Contract-Consent':'true','X-HOF-Contract-Term-Review':'1'},rfile=BytesIO(source))
        provider=Mock();provider.json.return_value={'candidates':[{'finishReason':'STOP','content':{'parts':[{'text':json.dumps(result())}]}}]}
        count=Mock();count.json.return_value={'totalTokens':1000}
        with patch.dict(api.os.environ,{'ENABLE_GEMINI_CONTRACT_TERM_REVIEW':'true','GEMINI_API_KEY':'fictional'}),patch.object(api,'SUPABASE_SERVICE_ROLE_KEY',KEY),patch.object(api,'_contract_review_enabled',return_value=True),patch.object(api,'_verified_user',return_value={'id':OWNER}),patch.object(api,'_contract_review_role',return_value=True),patch.object(api,'_contract_review_allowance',return_value=True) as quota,patch.object(review,'pdf_page_count',return_value=12),patch.object(review.httpx,'post',side_effect=[count,provider]) as post,patch.object(api,'_json_response') as output:
            api.handler.do_POST(request)
        status,value=output.call_args.args[1:];self.assertEqual(status,200);self.assertEqual(value['termReview']['pdfSha256'],hashlib.sha256(source).hexdigest());self.assertEqual(len(value['termReview']['candidates']),15)
        self.assertEqual(post.call_count,2);quota.assert_called_once_with(OWNER)
        status,scored=ContractTermRouteTests.call(self,body(value['termReview']['confirmationReceipt']))
        self.assertEqual(status,200);self.assertTrue(scored['ready']);self.assertEqual(scored['pdfSha256'],value['termReview']['pdfSha256'])

    def test_term_capability_is_opt_in_and_does_not_imply_larger_upload_availability(self):
        request=SimpleNamespace(path='/api/ai-offer-review?mode=contract-review',headers={'Authorization':'Bearer fixture'})
        with patch.dict(api.os.environ,{'ENABLE_GEMINI_CONTRACT_TERM_REVIEW':'true','ENABLE_GEMINI_CONTRACT_LARGE_UPLOADS':'false'}),patch.object(api,'SUPABASE_SERVICE_ROLE_KEY',KEY),patch.object(api,'_contract_review_enabled',return_value=True),patch.object(api,'_verified_user',return_value={'id':OWNER}),patch.object(api,'_contract_review_role',return_value=True),patch.object(api,'_json_response') as output,patch.object(api,'_contract_review_allowance') as quota:
            api.handler.do_GET(request)
        self.assertEqual(output.call_args.args[1:],(200,{'available':True,'contractTermReviewVersion':1}));quota.assert_not_called()


class ContractTermCompatibilityTests(unittest.TestCase):
    def test_enabled_server_preserves_legacy_review_prompt_and_shape_without_explicit_client_opt_in(self):
        original={'form':'unsupported','pageCount':1,'checks':[]}
        with patch.dict(api.os.environ,{'ENABLE_GEMINI_CONTRACT_TERM_REVIEW':'true'}),patch.object(api,'SUPABASE_SERVICE_ROLE_KEY',KEY),patch.object(review,'review_pdf',return_value=deepcopy(original)) as provider:
            value=api._review_contract_pdf(OWNER,b'%PDF-fictional',1,api_key='fictional')
        self.assertEqual(value,original);self.assertNotIn('include_offer_terms',provider.call_args.kwargs)

    def test_opted_in_client_refuses_disabled_protocol_before_reading_or_spending_allowance(self):
        request=SimpleNamespace(path='/api/ai-offer-review?mode=contract-review',headers={'Authorization':'Bearer fixture','X-HOF-Contract-Consent':'true','X-HOF-Contract-Term-Review':'1'},rfile=BytesIO(b'%PDF-'))
        with patch.dict(api.os.environ,{'ENABLE_GEMINI_CONTRACT_TERM_REVIEW':'false'}),patch.object(api,'_contract_review_enabled',return_value=True),patch.object(api,'_verified_user',return_value={'id':OWNER}),patch.object(api,'_contract_review_role',return_value=True),patch.object(api,'_json_response') as output,patch.object(api,'_contract_review_allowance') as quota,patch.object(review,'review_pdf') as provider:
            api.handler.do_POST(request)
        self.assertEqual(output.call_args.args[1],409);self.assertEqual(request.rfile.tell(),0);quota.assert_not_called();provider.assert_not_called()

class ContractTermAbstentionTests(unittest.TestCase):
    def test_explicit_zero_price_is_preserved_as_evidence_but_does_not_produce_a_misleading_strength_score(self):
        normalized=terms.normalize_candidates(candidates(offerPrice='0'),12)
        self.assertEqual(normalized[0]['value'],'0')
        receipt=terms.issue_review(OWNER,b'%PDF-fictional',normalized,KEY)
        with self.assertRaisesRegex(ValueError,'positive offer price'):
            terms.score_confirmed(OWNER,body(receipt['confirmationReceipt'],terms={**VALUES,'offerPrice':'0'}),KEY,api._rules_fallback)

    def test_unsupported_pdf_can_return_no_terms_without_conflicting_with_the_provider_array_schema(self):
        self.assertEqual(terms.TERM_SCHEMA['minItems'],0)
        count=Mock();count.json.return_value={'totalTokens':100}
        response=Mock();response.json.return_value={'candidates':[{'finishReason':'STOP','content':{'parts':[{'text':json.dumps({'form':'unsupported','checks':[],'offerTerms':[]})}]}}]}
        with patch.object(review.httpx,'post',side_effect=[count,response]):
            value=review.review_pdf(b'%PDF-fictional',1,api_key='fictional',include_offer_terms=True)
        self.assertEqual(value,{'form':'unsupported','pageCount':1,'checks':[],'offerTerms':[]})


class ContractTermStagedRouteTests(unittest.TestCase):
    def test_staged_review_uses_the_same_versioned_terms_and_owner_pdf_receipt(self):
        from contextlib import ExitStack
        from tests.test_contract_review_uploads import StorageFixture,PDF
        from lib import contract_review_uploads as uploads
        fixture=StorageFixture();self.addCleanup(fixture.client.close)
        with ExitStack() as stack:
            for name in ('request','patch','stream'):stack.enter_context(patch.object(uploads.httpx,name,getattr(fixture.client,name)))
            pdf=PDF+b' '*(4*1024*1024-len(PDF));item=fixture.prepare(pdf)
            raw=json.dumps({'action':'review_upload','contractUploadVersion':1,'uploadId':item['uploadId']}).encode()
            request=SimpleNamespace(path='/api/ai-offer-review?mode=contract-review',headers={'Content-Type':'application/json','Content-Length':str(len(raw)),'Authorization':'Bearer fixture','X-HOF-Contract-Consent':'true','X-HOF-Contract-Term-Review':'1'},rfile=BytesIO(raw))
            count=Mock();count.json.return_value={'totalTokens':1000}
            generated=Mock();generated.json.return_value={'candidates':[{'finishReason':'STOP','content':{'parts':[{'text':json.dumps(result())}]}}]}
            with patch.dict(api.os.environ,{'ENABLE_GEMINI_CONTRACT_TERM_REVIEW':'true','ENABLE_GEMINI_CONTRACT_LARGE_UPLOADS':'true','CRON_SECRET':'fake-'+('x'*40),'GEMINI_API_KEY':'fictional'}),patch.object(api,'SUPABASE_SERVICE_ROLE_KEY',KEY),patch.object(api,'_contract_review_enabled',return_value=True),patch.object(api,'_verified_user',return_value={'id':OWNER}),patch.object(api,'_contract_review_role',return_value=True),patch.object(api,'_contract_review_allowance',return_value=True),patch.object(api,'_contract_upload_store',return_value=fixture.service),patch.object(review.httpx,'post',side_effect=[count,generated]) as provider,patch.object(api,'_json_response') as output:
                api.handler.do_POST(request)
            status,value=output.call_args.args[1:];self.assertEqual(status,200);self.assertEqual(provider.call_count,2)
            self.assertEqual(value['termReview']['pdfSha256'],hashlib.sha256(pdf).hexdigest());self.assertEqual(fixture.rows[item['uploadId']]['status'],'completed')
            self.assertEqual(len(value['termReview']['candidates']),15)
