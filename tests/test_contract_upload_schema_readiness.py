import copy
from contextlib import contextmanager, redirect_stderr, redirect_stdout
import io
import json
import tempfile
from pathlib import Path
import unittest
from unittest.mock import patch
from tests.test_production_schema_readiness import MODULE as module
BASE={"contract":module.EXPECTED_CONTRACT,"ready":True,"missing":[]}
ENV={"SUPABASE_URL":"https://fictional.supabase.co","SUPABASE_SERVICE_ROLE_KEY":"sb_secret_fictional"}
from scripts.check_contract_upload_schema_snapshot import compare

EXPECTED=json.loads(module.UPLOAD_CONTRACT.read_text())
BUCKET={'id':'contract-review-uploads','public':False,'file_size_limit':20971520,'allowed_mime_types':['application/pdf'],'versioning_status':'DISABLED'}
ENABLED={**ENV,'ENABLE_GEMINI_CONTRACT_LARGE_UPLOADS':'true','ENABLE_GEMINI_CONTRACT_REVIEW':'true','GEMINI_API_KEY':'fictional-gemini','CRON_SECRET':'fictional-'*8}


class UploadReleaseSchemaTests(unittest.TestCase):
    def test_exact_contract_and_every_required_field_are_checked(self):
        self.assertEqual(compare(EXPECTED,EXPECTED),[])
        for key in EXPECTED:
            changed=copy.deepcopy(EXPECTED);changed.pop(key)
            if key=='contract':
                with self.assertRaises(ValueError):compare(changed,EXPECTED)
            else:self.assertIn(key,compare(changed,EXPECTED))
        self.assertIn('unexpected_fields',compare({**EXPECTED,'extra':'PRIVATE'},EXPECTED))

    def test_flag_matches_runtime_exact_true_and_explicit_empty_override(self):
        for value in ('','TRUE',' true ','1','yes','false'):
            with patch.dict(module.os.environ,{'ENABLE_GEMINI_CONTRACT_LARGE_UPLOADS':value},clear=True):self.assertFalse(module.large_uploads_requested({'ENABLE_GEMINI_CONTRACT_LARGE_UPLOADS':'true'}))
        with patch.dict(module.os.environ,{},clear=True):self.assertTrue(module.large_uploads_requested(ENABLED))

    def fetch(self,*,snapshot=EXPECTED,bucket=BUCKET,error=None):
        calls=[]
        @contextmanager
        def opened(request,timeout):
            calls.append(request)
            if error:raise error
            if request.method=='POST':
                self.assertTrue(request.full_url.endswith('/rpc/hof_contract_upload_schema_snapshot'));self.assertEqual(request.data,b'{}')
                yield io.StringIO(json.dumps(snapshot))
            else:
                self.assertEqual(request.method,'GET');self.assertTrue(request.full_url.endswith('/storage/v1/bucket/contract-review-uploads'))
                self.assertIsNone(request.data);yield io.StringIO(json.dumps(bucket))
        with patch.object(module,'urlopen',side_effect=opened):result=module.fetch_upload_readiness('https://fictional.supabase.co','sb_secret_fictional')
        return result,calls

    def test_enabled_probe_reads_metadata_only_and_explicit_disabled_versioning(self):
        result,calls=self.fetch();self.assertEqual(result,[]);self.assertEqual(len(calls),2)
        self.assertNotIn('Authorization',calls[0].headers)
        for status in (None,'ENABLED','SUSPENDED','disabled',False):
            result,_=self.fetch(bucket={**BUCKET,'versioning_status':status});self.assertEqual(result,['storage_versioning_unverified'])
        missing={key:value for key,value in BUCKET.items() if key!='versioning_status'}
        self.assertEqual(self.fetch(bucket=missing)[0],['storage_versioning_unverified'])

    def test_public_wrong_type_oversize_or_wrong_bucket_metadata_refuses(self):
        for change in ({'id':'other'},{'public':True},{'public':0},{'file_size_limit':20971521},{'file_size_limit':'20971520'},{'allowed_mime_types':['application/pdf','text/plain']}):
            self.assertEqual(self.fetch(bucket={**BUCKET,**change})[0],['storage_bucket_configuration'])
        self.assertEqual(self.fetch(bucket=None)[0],['storage_bucket_configuration'])

    def test_database_drift_stops_before_storage_api(self):
        for change in ({'routine':None},{'storagePolicy':None},{'storageObjectsRls':False},{'bucket':None}):
            result,calls=self.fetch(snapshot={**EXPECTED,**change});self.assertTrue(result);self.assertEqual(len(calls),1)

    def test_configuration_requires_existing_review_key_cleanup_key_and_single_daily_job(self):
        with patch.dict(module.os.environ,ENABLED,clear=True):self.assertTrue(module.upload_configuration_ready({}))
        for change in ({'CRON_SECRET':''},{'CRON_SECRET':'short'},{'CRON_SECRET':ENABLED['CRON_SECRET']+'\n'},{'CRON_SECRET':' '+ENABLED['CRON_SECRET']},{'GEMINI_API_KEY':''},{'ENABLE_GEMINI_CONTRACT_REVIEW':'false'}):
            with patch.dict(module.os.environ,{**ENABLED,**change},clear=True):self.assertFalse(module.upload_configuration_ready(ENABLED))
        with tempfile.TemporaryDirectory() as directory,patch.object(module,'REPO_ROOT',Path(directory)),patch.dict(module.os.environ,ENABLED,clear=True):
            path=Path(directory)/'vercel.json'
            for jobs in ([],[{'path':'/wrong','schedule':'0 6 * * *'}],[{'path':'/api/ai-offer-review?mode=contract-review-cleanup','schedule':'* * * * *'}],[{'path':'/api/ai-offer-review?mode=contract-review-cleanup','schedule':'0 6 * * *'}]*2):
                path.write_text(json.dumps({'crons':jobs}));self.assertFalse(module.upload_configuration_ready({}))
            for config in ([],None,{}, {'crons':None}):
                path.write_text(json.dumps(config));self.assertFalse(module.upload_configuration_ready({}))

    def main(self,env,*,differences=(),error=None):
        output=io.StringIO()
        with patch.dict(module.os.environ,env,clear=True),patch.object(module,'fetch_readiness',return_value=BASE),patch.object(module,'fetch_upload_readiness',return_value=list(differences),side_effect=error) as calls,redirect_stderr(output),redirect_stdout(output):
            status=module.main([])
        return status,output.getvalue(),calls.call_count

    def test_protected_review_key_requires_scoped_production_metadata(self):
        env = {'VERCEL_TOKEN':'fictional-token','VERCEL_PROJECT_ID':'prj_fictional',
               'VERCEL_ORG_ID':'team_fictional'}
        row = {'key':'GEMINI_API_KEY','type':'sensitive','target':['production']}
        calls = []
        @contextmanager
        def opened(request, timeout):
            calls.append(request)
            yield io.StringIO(json.dumps({'envs':[row]}))
        with patch.dict(module.os.environ,env,clear=True),patch.object(module,'urlopen',side_effect=opened):
            self.assertTrue(module.review_key_configured({'GEMINI_API_KEY':'[SENSITIVE]'}))
            self.assertIn('decrypt=false', calls[0].full_url)
            self.assertIn('/projects/prj_fictional/env?', calls[0].full_url)
            self.assertIn('teamId=team_fictional', calls[0].full_url)
            self.assertEqual(calls[0].method,'GET')
            self.assertIsNone(calls[0].data)
        for change in ({'type':'encrypted'},{'target':['preview']},
                       {'gitBranch':'feature'},{'customEnvironmentIds':['env_other']},
                       {'key':'OTHER'}):
            with patch.dict(module.os.environ,env,clear=True),patch.object(module,'urlopen',return_value=io.StringIO(json.dumps({'envs':[{**row,**change}]}))):
                self.assertFalse(module.review_key_configured({'GEMINI_API_KEY':'[SENSITIVE]'}))
        for payload in ({'envs':[row,row]}, {'envs':[]}, {}, []):
            with patch.dict(module.os.environ,env,clear=True),patch.object(module,'urlopen',return_value=io.StringIO(json.dumps(payload))):
                self.assertFalse(module.review_key_configured({}))
        for override in ('','[SENSITIVE]'):
            with patch.dict(module.os.environ,{**env,'GEMINI_API_KEY':override},clear=True),patch.object(module,'urlopen') as call:
                self.assertFalse(module.review_key_configured({'GEMINI_API_KEY':'[SENSITIVE]'}))
                call.assert_not_called()
        with patch.dict(module.os.environ,{},clear=True):
            self.assertFalse(module.review_key_configured({'GEMINI_API_KEY':'[SENSITIVE]'}))

    def test_metadata_errors_never_print_provider_or_secret_response(self):
        env = {**ENABLED,'VERCEL_TOKEN':'PRIVATE_TOKEN','VERCEL_PROJECT_ID':'prj_fictional',
               'VERCEL_ORG_ID':'team_fictional'}
        env.pop('GEMINI_API_KEY')
        output=io.StringIO()
        with patch.dict(module.os.environ,env,clear=True),patch.object(module,'fetch_readiness',return_value=BASE),patch.object(module,'urlopen',side_effect=ValueError('PRIVATE_RESPONSE')),redirect_stderr(output):
            self.assertEqual(module.main([]),2)
        self.assertNotIn('PRIVATE',output.getvalue())

    def test_disabled_legacy_release_avoids_new_probe_or_configuration(self):
        self.assertEqual(self.main(ENV)[::2],(0,0))

    def test_enabled_success_configuration_and_metadata_errors_fail_safely(self):
        self.assertEqual(self.main(ENABLED)[::2],(0,1))
        self.assertEqual(self.main({**ENABLED,'CRON_SECRET':''})[::2],(2,0))
        self.assertEqual(self.main(ENABLED,differences=['storagePolicy'])[::2],(1,1))
        status,output,calls=self.main(ENABLED,error=ValueError('PRIVATE_BUCKET_OR_CREDENTIAL'))
        self.assertEqual((status,calls),(2,1));self.assertNotIn('PRIVATE',output);self.assertNotIn(ENABLED['CRON_SECRET'],output)


if __name__=='__main__':unittest.main()
