"""Actual bounded private-upload service and authenticated routes; no network/model."""
from contextlib import ExitStack
from copy import deepcopy
from datetime import datetime, timedelta, timezone
from io import BytesIO
import hashlib
import json
from pathlib import Path
import unittest
from unittest.mock import Mock, patch

import httpx
from lib import contract_review_uploads as uploads, contract_ai_review as contract
from tests.test_ai_review_server_endpoint import MODULE as api

OWNER='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
OTHER='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
PDF=(Path(__file__).parent/'fixtures/trec_39_11_source.pdf').read_bytes()


class StorageFixture:
    def __init__(self):
        self.now=datetime(2026,12,10,14,tzinfo=timezone.utc)
        self.rows={};self.files={};self.events=[];self.public=False;self.false_delete=False
        self.false_metadata_delete=False;self.lost_claim=False;self.race_claim=False;self.length=None
        self.capacity=10;self.url_only=False;self.versioning='DISABLED'
        self.client=httpx.Client(transport=httpx.MockTransport(self.handle))
        self.service=uploads.ContractReviewUploads('https://fixture.invalid',{'Authorization':'Bearer private-fixture'},now=lambda:self.now)

    def handle(self,req):
        self.events.append((req.method,req.url.path))
        if req.headers.get('Authorization')!='Bearer private-fixture':raise AssertionError('Missing service authorization')
        path=req.url.path;query=req.url.params
        body=json.loads(req.content) if req.content else {}
        if path=='/storage/v1/bucket/'+uploads.BUCKET:
            return httpx.Response(200,json={'id':uploads.BUCKET,'public':self.public,'file_size_limit':uploads.MAX_BYTES,'allowed_mime_types':['application/pdf'],'versioning_status':self.versioning})
        if path=='/rest/v1/rpc/hof_reserve_contract_review_upload':
            if len(self.rows)>=self.capacity:return httpx.Response(200,json=[])
            row={'id':body['p_id'],'owner_id':body['p_owner'],'byte_size':body['p_bytes'],'sha256':body['p_sha256'],
                 'status':'pending','created_at':self.now.isoformat(),'cleanup_after':(self.now+timedelta(minutes=125)).isoformat()}
            self.rows[row['id']]=row;return httpx.Response(200,json=[deepcopy(row)])
        if path.startswith('/storage/v1/object/upload/sign/'):
            self.assert_path(path.split('/'+uploads.BUCKET+'/',1)[1])
            assert body=={} and req.headers.get('x-upsert')!='true'
            return httpx.Response(200,json={'url':path.removeprefix('/storage/v1')+'?token=fictional-insert-only-token'} if self.url_only else {'token':'fictional-insert-only-token'})
        if path=='/storage/v1/object/'+uploads.BUCKET and req.method=='DELETE':
            for key in body['prefixes']:
                self.assert_path(key)
                if not self.false_delete:self.files.pop(key,None)
            return httpx.Response(200,json=[])
        if path=='/storage/v1/object/list/'+uploads.BUCKET:
            matches=[{'name':key.split('/')[1]} for key in self.files if key.startswith(body['prefix']+'/') and body['search'] in key]
            return httpx.Response(200,json=matches)
        if path.startswith('/storage/v1/object/'+uploads.BUCKET+'/'):
            key=path.split('/'+uploads.BUCKET+'/',1)[1];self.assert_path(key)
            if key not in self.files:return httpx.Response(404,json={'error':'missing'})
            data=self.files[key];return httpx.Response(200,content=data,headers={'Content-Type':'application/pdf','Content-Length':str(self.length if self.length is not None else len(data))})
        if path=='/rest/v1/'+uploads.TABLE:
            selected=[r for r in self.rows.values() if all(k not in query or query[k]=='eq.'+r[k] for k in ('id','owner_id','status'))]
            if 'cleanup_after' in query:
                cutoff=datetime.fromisoformat(query['cleanup_after'][4:]);selected=[r for r in selected if datetime.fromisoformat(r['cleanup_after'])<=cutoff]
            if req.method=='GET':return httpx.Response(200,json=deepcopy(selected))
            if req.method=='PATCH':
                if self.race_claim:self.race_claim=False;selected=[]
                for row in selected:row.update(body)
                if self.lost_claim:self.lost_claim=False;return httpx.Response(503,json={'error':'lost response'})
                return httpx.Response(200,json=deepcopy(selected))
            if req.method=='DELETE':
                if not self.false_metadata_delete:
                    for row in selected:del self.rows[row['id']]
                return httpx.Response(204)
        raise AssertionError((req.method,path))

    def assert_path(self,path):
        parts=path.split('/')
        assert len(parts)==2 and len(parts[0])==36 and len(parts[1])==40
        assert path==uploads.ContractReviewUploads.path(self.rows[parts[1][:-4]])

    def prepare(self,pdf=PDF):
        value=self.service.prepare(OWNER,{'contractUploadVersion':1,'action':'prepare_upload','byteSize':len(pdf),'sha256':hashlib.sha256(pdf).hexdigest()})
        self.files[value['upload']['path']]=pdf
        return value


class ContractReviewUploadTests(unittest.TestCase):
    def setUp(self):
        self.f=StorageFixture();self.stack=ExitStack();self.addCleanup(self.stack.close);self.addCleanup(self.f.client.close)
        for name in ('request','patch','stream'):
            self.stack.enter_context(patch.object(uploads.httpx,name,getattr(self.f.client,name)))
        self.quota=Mock(return_value=True);self.model=Mock(return_value={'form':'unsupported','pageCount':1,'checks':[]})

    def review(self,item,owner=OWNER):
        return self.f.service.review(owner,{'contractUploadVersion':1,'action':'review_upload','uploadId':item['uploadId']},page_count=contract.pdf_page_count,allowance=self.quota,review_pdf=self.model,api_key='fictional-model-key')

    def test_20mb_original_is_verified_and_reviewed_once_with_no_credential_or_url_in_review_body(self):
        pdf=PDF+b' '*(uploads.MAX_BYTES-len(PDF));item=self.f.prepare(pdf)
        self.assertEqual(set(item),{'contractUploadVersion','uploadId','maxPdfBytes','upload'})
        self.assertEqual(self.review(item)['form'],'unsupported');self.quota.assert_called_once_with(OWNER)
        args,kwargs=self.model.call_args;self.assertEqual(hashlib.sha256(args[0]).hexdigest(),hashlib.sha256(pdf).hexdigest());self.assertEqual(args[1],1)
        self.assertEqual(self.f.rows[item['uploadId']]['status'],'completed')
        with self.assertRaises(uploads.UploadError):self.review(item)
        self.assertEqual(self.model.call_count,1)
        self.assertTrue(self.f.files,'Retain until insert capability expires; no untracked late recreation.')

    def test_raw_legacy_route_stays_3mb_while_owned_staged_route_accepts_20mb(self):
        pdf=PDF+b' '*(4*1024*1024-len(PDF))
        with self.assertRaisesRegex(ValueError,'3 MB'):contract.pdf_page_count(pdf)
        self.assertEqual(contract.pdf_page_count(pdf,max_bytes=uploads.MAX_BYTES),1)
        with self.assertRaisesRegex(ValueError,'20 MB'):contract.pdf_page_count(b'%PDF-'+b' '*(uploads.MAX_BYTES-4),max_bytes=uploads.MAX_BYTES)

    def test_owner_url_authority_bad_size_and_public_bucket_never_reach_model(self):
        for bad in [{'contractUploadVersion':1,'action':'prepare_upload','byteSize':True,'sha256':'a'*64},
                    {'contractUploadVersion':1,'action':'prepare_upload','byteSize':uploads.MAX_BYTES+1,'sha256':'a'*64},
                    {'contractUploadVersion':1,'action':'prepare_upload','byteSize':5,'sha256':'x'},
                    {'contractUploadVersion':1,'action':'prepare_upload','byteSize':5,'sha256':'a'*64,'url':'https://untrusted.invalid'}]:
            with self.assertRaises(uploads.UploadError):self.f.service.prepare(OWNER,bad)
        self.assertEqual(self.f.events,[])
        self.f.public=True
        with self.assertRaises(RuntimeError):self.f.prepare()
        self.assertEqual(self.f.rows,{})
        self.f.public=False;item=self.f.prepare()
        with self.assertRaises(uploads.UploadError):self.review(item,OTHER)
        self.model.assert_not_called();self.quota.assert_not_called()

    def test_changed_truncated_or_overlong_stored_pdf_and_invalid_page_count_do_not_spend_review_quota(self):
        for corrupt in ('hash','short','long','pages'):
            item=self.f.prepare();path=item['upload']['path']
            if corrupt=='hash':self.f.files[path]=self.f.files[path][:-1]+b'x'
            if corrupt=='short':self.f.files[path]=self.f.files[path][:-1]
            if corrupt=='long':self.f.files[path]+=b'x'
            if corrupt=='pages':
                from pypdf import PdfWriter
                writer=PdfWriter()
                for _ in range(101):writer.add_blank_page(width=612,height=792)
                stream=BytesIO();writer.write(stream);data=stream.getvalue();row=self.f.rows[item['uploadId']]
                row.update(byte_size=len(data),sha256=hashlib.sha256(data).hexdigest());self.f.files[path]=data
            with self.subTest(corrupt=corrupt),self.assertRaises(uploads.UploadError):self.review(item)
        self.quota.assert_not_called();self.model.assert_not_called()

    def test_unconfirmed_claim_and_concurrent_claim_cannot_generate_or_be_replayed(self):
        item=self.f.prepare();self.f.lost_claim=True
        with self.assertRaises(httpx.HTTPStatusError):self.review(item)
        with self.assertRaises(uploads.UploadError):self.review(item)
        self.model.assert_not_called()
        item=self.f.prepare();self.f.race_claim=True
        with self.assertRaises(uploads.UploadError):self.review(item)
        self.model.assert_not_called()

    def test_model_timeout_or_exhausted_quota_closes_same_request_and_never_retries(self):
        item=self.f.prepare();self.model.side_effect=RuntimeError('private-provider-diagnostic')
        with self.assertRaises(RuntimeError):self.review(item)
        self.assertEqual(self.f.rows[item['uploadId']]['status'],'failed')
        with self.assertRaises(uploads.UploadError):self.review(item)
        self.assertEqual(self.model.call_count,1)
        self.model.reset_mock();self.model.side_effect=None;self.quota.return_value=False;item=self.f.prepare()
        with self.assertRaises(uploads.UploadError) as error:self.review(item)
        self.assertEqual(error.exception.status,429);self.model.assert_not_called()

    def test_signed_uploads_are_not_cleaned_before_expiry_or_while_review_can_start_near_cleanup(self):
        item=self.f.prepare();self.assertEqual(self.f.service.cleanup(),0)
        self.f.now+=timedelta(minutes=116)
        with self.assertRaises(uploads.UploadError):self.review(item)
        self.assertEqual(self.f.service.cleanup(),0);self.model.assert_not_called()
        self.f.now+=timedelta(minutes=10);self.assertEqual(self.f.service.cleanup(),1)
        self.assertEqual(self.f.files,{});self.assertEqual(self.f.rows,{})

    def test_storage_or_metadata_delete_failure_retains_capacity_for_verified_retry(self):
        item=self.f.prepare();self.f.now+=timedelta(minutes=126);self.f.false_delete=True
        with self.assertRaises(RuntimeError):self.f.service.cleanup()
        self.assertIn(item['uploadId'],self.f.rows)
        self.f.false_delete=False;self.f.false_metadata_delete=True
        with self.assertRaises(RuntimeError):self.f.service.cleanup()
        self.assertIn(item['uploadId'],self.f.rows);self.assertEqual(self.f.files,{})
        self.f.false_metadata_delete=False;self.assertEqual(self.f.service.cleanup(),1)

    def test_capacity_exhaustion_and_discard_never_dispatch_model_or_widen_storage(self):
        self.f.capacity=1;item=self.f.prepare()
        with self.assertRaises(uploads.UploadError) as error:self.f.prepare()
        self.assertEqual(error.exception.status,429)
        self.assertTrue(self.f.service.discard(OWNER,{'contractUploadVersion':1,'action':'discard_upload','uploadId':item['uploadId']})['cleanupPending'])
        with self.assertRaises(uploads.UploadError):self.review(item)
        self.assertEqual(len(self.f.files),1);self.model.assert_not_called()


class ContractReviewUploadRouteTests(unittest.TestCase):
    def invoke(self,data,user=OWNER,role=True,consent=True,enabled=True):
        raw=json.dumps(data).encode();request=type('Request',(),{})();request.path='/api/ai-offer-review?mode=contract-review'
        request.headers={'Authorization':'Bearer fixture','Content-Type':'application/json','Content-Length':str(len(raw)),'X-HOF-Contract-Consent':str(consent).lower()};request.rfile=BytesIO(raw)
        with patch.dict(api.os.environ,{'ENABLE_GEMINI_CONTRACT_LARGE_UPLOADS':str(enabled).lower(),'CRON_SECRET':'fictional-cron-secret-'+'x'*32}),patch.object(api,'_contract_review_enabled',return_value=True),patch.object(api,'_verified_user',return_value={'id':user} if user else None),patch.object(api,'_contract_review_role',return_value=role),patch.object(api,'_contract_upload_store') as factory,patch.object(api,'_contract_review_allowance',return_value=True) as quota,patch.object(api,'_json_response') as send:
            factory.return_value.prepare.return_value={'contractUploadVersion':1,'uploadId':'fixture'}
            api.handler.do_POST(request)
            return send.call_args.args[1:],factory,quota,request

    def test_auth_role_consent_and_disabled_large_upload_refuse_before_body_or_storage(self):
        for kwargs,status in [({'user':None},401),({'role':False},403),({'consent':False},400),({'enabled':False},503)]:
            (actual,_),factory,quota,request=self.invoke({'contractUploadVersion':1,'action':'prepare_upload'},**kwargs)
            self.assertEqual(actual,status);factory.assert_not_called();quota.assert_not_called();self.assertEqual(request.rfile.tell(),0)

    def test_valid_prepare_uses_separate_upload_quota_and_never_passes_caller_identity_to_storage(self):
        (status,result),factory,quota,_=self.invoke({'contractUploadVersion':1,'action':'prepare_upload','byteSize':5,'sha256':'a'*64})
        self.assertEqual(status,200);quota.assert_called_once_with(OWNER,upload=True)
        self.assertEqual(factory.return_value.prepare.call_args.args[0],OWNER)
        self.assertEqual(result['contractUploadVersion'],1)

    def test_cleanup_requires_exact_private_authorization_and_runs_even_when_review_feature_is_off(self):
        request=type('Request',(),{})();request.path='/api/ai-offer-review?mode=contract-review-cleanup';request.headers={'Authorization':'Bearer wrong'}
        secret='fictional-'+('x'*40)
        with patch.dict(api.os.environ,{'CRON_SECRET':secret,'ENABLE_GEMINI_CONTRACT_LARGE_UPLOADS':'false'}),patch.object(api,'_contract_upload_store') as factory,patch.object(api,'_json_response') as send:
            api.handler.do_GET(request);self.assertEqual(send.call_args.args[1],401);factory.assert_not_called()
            request.headers['Authorization']='Bearer '+secret;factory.return_value.cleanup.return_value=2
            api.handler.do_GET(request);self.assertEqual(send.call_args.args[1:],(200,{'removed':2}))

class ContractReviewUploadIntegrationTests(unittest.TestCase):
    setUp=ContractReviewUploadTests.setUp
    def test_authenticated_prepare_and_review_route_carries_only_small_json_requests(self):
        pdf=PDF+b' '*(4*1024*1024-len(PDF))
        def invoke(data):
            raw=json.dumps(data).encode();request=type('Request',(),{})()
            request.path='/api/ai-offer-review?mode=contract-review'
            request.headers={'Authorization':'Bearer fixture','Content-Type':'application/json','Content-Length':str(len(raw)),'X-HOF-Contract-Consent':'true'};request.rfile=BytesIO(raw)
            with patch.dict(api.os.environ,{'ENABLE_GEMINI_CONTRACT_LARGE_UPLOADS':'true','CRON_SECRET':'fictional-'+('x'*40),'GEMINI_API_KEY':'fictional-model-key'}),patch.object(api,'_contract_review_enabled',return_value=True),patch.object(api,'_verified_user',return_value={'id':OWNER}),patch.object(api,'_contract_review_role',return_value=True),patch.object(api,'_contract_upload_store',return_value=self.f.service),patch.object(api,'_contract_review_allowance',self.quota),patch.object(contract,'review_pdf',self.model),patch.object(api,'_json_response') as output:
                api.handler.do_POST(request)
            self.assertLess(len(raw),512);return output.call_args.args[1:]
        status,item=invoke({'contractUploadVersion':1,'action':'prepare_upload','byteSize':len(pdf),'sha256':hashlib.sha256(pdf).hexdigest()})
        self.assertEqual(status,200);self.f.files[item['upload']['path']]=pdf
        status,result=invoke({'contractUploadVersion':1,'action':'review_upload','uploadId':item['uploadId']})
        self.assertEqual(status,200);self.assertEqual(result['form'],'unsupported')
        self.assertEqual(self.quota.call_args_list[0].args,(OWNER,));self.assertEqual(self.quota.call_args_list[0].kwargs,{'upload':True})
        self.assertEqual(self.quota.call_args_list[1].kwargs,{})
        self.model.assert_called_once();self.assertNotIn('token',json.dumps(result))
        self.assertEqual(invoke({'contractUploadVersion':1,'action':'review_upload','uploadId':item['uploadId']})[0],409)
        self.model.assert_called_once()

    def test_cleanup_does_not_trust_a_response_containing_an_unexpired_row(self):
        item=self.f.prepare();original=self.f.handle
        def malicious(req):
            if req.method=='GET' and req.url.path=='/rest/v1/'+uploads.TABLE and 'cleanup_after' in req.url.params:
                return httpx.Response(200,json=[deepcopy(self.f.rows[item['uploadId']])])
            return original(req)
        self.f.client.close();self.f.client=httpx.Client(transport=httpx.MockTransport(malicious))
        with patch.object(uploads.httpx,'request',self.f.client.request):
            with self.assertRaisesRegex(RuntimeError,'deadline'):self.f.service.cleanup()
        self.assertIn(item['upload']['path'],self.f.files)
        self.f.client.close()

    def test_stream_with_false_size_metadata_and_no_length_is_still_bounded(self):
        item=self.f.prepare();row=self.f.rows[item['uploadId']];original=self.f.handle
        def oversized(req):
            if req.method=='GET' and req.url.path.startswith('/storage/v1/object/'+uploads.BUCKET+'/'):
                response=httpx.Response(200,content=PDF+b'x',headers={'Content-Type':'application/pdf'})
                del response.headers['Content-Length'];return response
            return original(req)
        self.f.client.close();self.f.client=httpx.Client(transport=httpx.MockTransport(oversized))
        with patch.object(uploads.httpx,'stream',self.f.client.stream):
            with self.assertRaisesRegex(uploads.UploadError,'exceeded'):self.f.service.download(row)
        self.model.assert_not_called();self.f.client.close()

class ContractReviewUploadFailureTests(unittest.TestCase):
    setUp=ContractReviewUploadTests.setUp
    review=ContractReviewUploadTests.review

    def test_invalid_pdf_cannot_be_downloaded_repeatedly_without_model_quota(self):
        item=self.f.prepare();path=item['upload']['path'];self.f.files[path]=PDF[:-1]+b'x'
        with self.assertRaises(uploads.UploadError):self.review(item)
        self.assertEqual(self.f.rows[item['uploadId']]['status'],'failed')
        before=len([e for e in self.f.events if e==('GET','/storage/v1/object/'+uploads.BUCKET+'/'+path)])
        with self.assertRaises(uploads.UploadError):self.review(item)
        after=len([e for e in self.f.events if e==('GET','/storage/v1/object/'+uploads.BUCKET+'/'+path)])
        self.assertEqual((before,after),(1,1));self.quota.assert_not_called();self.model.assert_not_called()

    def test_lost_completed_receipt_still_cannot_replay_the_model_request(self):
        item=self.f.prepare()
        def model(*args,**kwargs):
            self.f.lost_claim=True
            return {'form':'unsupported','pageCount':1,'checks':[]}
        self.model.side_effect=model
        with self.assertRaises(httpx.HTTPStatusError):self.review(item)
        self.assertEqual(self.f.rows[item['uploadId']]['status'],'completed')
        with self.assertRaises(uploads.UploadError):self.review(item)
        self.model.assert_called_once()


class ContractReviewUploadVendorWireTests(unittest.TestCase):
    setUp=ContractReviewUploadTests.setUp
    def test_current_storage_signing_response_url_is_normalized_without_exposing_url_or_root_key(self):
        self.f.url_only=True;result=self.f.prepare()
        self.assertEqual(result['upload']['token'],'fictional-insert-only-token')
        self.assertEqual(set(result['upload']),{'bucket','path','token'})
        self.assertNotIn('private-fixture',json.dumps(result))

class LargeContractInputBudgetTests(unittest.TestCase):
    def response(self,value):
        result=Mock();result.json.return_value=value;return result

    def test_exact_counted_content_is_generated_once_only_below_hard_input_limit(self):
        count=self.response({'totalTokens':100_000})
        generated=self.response({'candidates':[{'finishReason':'STOP','content':{'parts':[{'text':json.dumps({'form':'unsupported','checks':[]})}]}}]})
        with patch.object(contract.httpx,'post',side_effect=[count,generated]) as post:
            self.assertEqual(contract.review_pdf(PDF,1,api_key='fictional',max_input_tokens=100_000)['form'],'unsupported')
        self.assertEqual(post.call_count,2)
        counted=post.call_args_list[0].kwargs['json']['generateContentRequest'];packet=post.call_args_list[1].kwargs['json']
        self.assertEqual({k:v for k,v in counted.items() if k!='model'},packet)
        self.assertEqual(packet['generationConfig']['maxOutputTokens'],1600)

    def test_over_budget_missing_or_invalid_count_refuses_generation_without_fallback(self):
        for value in [{'totalTokens':100_001},{'totalTokens':True},{'totalTokens':0},{'totalTokens':'100'},{}]:
            with self.subTest(value=value),patch.object(contract.httpx,'post',return_value=self.response(value)) as post:
                with self.assertRaises(ValueError):contract.review_pdf(PDF,1,api_key='fictional',max_input_tokens=100_000)
                post.assert_called_once();self.assertTrue(post.call_args.args[0].endswith(':countTokens'))


class ContractReviewUploadVersioningTests(unittest.TestCase):
    setUp=ContractReviewUploadTests.setUp
    def test_versioned_or_suspended_bucket_never_accepts_new_uploads_or_releases_purge_capacity(self):
        for mode in ['ENABLED','SUSPENDED',None,'',False,{},[]]:
            self.f.versioning=mode
            with self.assertRaises(RuntimeError):self.f.prepare()
            self.assertEqual(self.f.rows,{})
        self.f.versioning='DISABLED';item=self.f.prepare();self.f.now+=timedelta(minutes=126)
        for mode in ['ENABLED','SUSPENDED',None,'',False,{},[]]:
            self.f.versioning=mode
            before=len(self.f.events)
            with self.assertRaises(RuntimeError):self.f.service.cleanup()
            self.assertFalse(any(method=='DELETE' for method,_ in self.f.events[before:]))
            self.assertIn(item['uploadId'],self.f.rows);self.assertIn(item['upload']['path'],self.f.files)
        self.f.versioning='DISABLED'
        self.assertEqual(self.f.service.cleanup(),1)
