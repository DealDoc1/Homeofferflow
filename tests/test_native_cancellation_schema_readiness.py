import copy
from contextlib import contextmanager, redirect_stderr, redirect_stdout
import importlib.util
import io
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
from scripts.check_native_cancellation_schema_snapshot import compare

ROOT=Path(__file__).resolve().parents[1]
SPEC=importlib.util.spec_from_file_location('production_readiness_cancellation',ROOT/'scripts/check_production_schema_readiness.py')
module=importlib.util.module_from_spec(SPEC);SPEC.loader.exec_module(module)
EXPECTED=json.loads(module.CANCELLATION_CONTRACT.read_text())
BASE={'contract':module.EXPECTED_CONTRACT,'ready':True,'missing':[]}
ENV={'SUPABASE_URL':'https://fictional.supabase.co','SUPABASE_SERVICE_ROLE_KEY':'sb_secret_fictional','STRIPE_SECRET_KEY':'fictional-'*8}


class CancellationReleaseSchemaTests(unittest.TestCase):
    def test_exact_contract_accepts_but_missing_security_function_or_unknown_fields_fail(self):
        self.assertEqual(compare(EXPECTED,EXPECTED),[])
        for key in EXPECTED:
            if key=='contract':continue
            changed=copy.deepcopy(EXPECTED);changed.pop(key)
            self.assertIn(key,compare(changed,EXPECTED))
        self.assertIn('unexpected_fields',compare({**EXPECTED,'private':'untrusted'},EXPECTED))
        for value in (None,[],{'contract':'older'}):
            with self.assertRaises(ValueError):compare(value,EXPECTED)

    def test_known_dangerous_schema_mutations_are_detected(self):
        variants=[]
        for role in ('anon','authenticated'):
            changed=copy.deepcopy(EXPECTED);changed['routine']['permissions'][role]=True;variants.append(changed)
        for key,value in [('securityDefiner',True),('bodyMd5','0'*32),('settings',['search_path=public'])]:
            changed=copy.deepcopy(EXPECTED);changed['routine'][key]=value;variants.append(changed)
        changed=copy.deepcopy(EXPECTED);changed['constraints']=[];variants.append(changed)
        changed=copy.deepcopy(EXPECTED);changed['columns'][0]['grants']=[{'role':'authenticated','privilege':'UPDATE','grantable':False}];variants.append(changed)
        for changed in variants:self.assertTrue(compare(changed,EXPECTED))

    def test_optional_flag_matches_runtime_and_explicit_empty_process_value_wins(self):
        for value in ('1',' TRUE ','yes','on'):
            with patch.dict(module.os.environ,{'ENABLE_NATIVE_BILLING_CANCELLATION':value},clear=True):self.assertTrue(module.cancellation_enabled({}))
        for value in ('','false','0','off','invalid'):
            with patch.dict(module.os.environ,{'ENABLE_NATIVE_BILLING_CANCELLATION':value},clear=True):self.assertFalse(module.cancellation_enabled({'ENABLE_NATIVE_BILLING_CANCELLATION':'true'}))
        with patch.dict(module.os.environ,{},clear=True):self.assertTrue(module.cancellation_enabled({'ENABLE_NATIVE_BILLING_CANCELLATION':'true'}))

    def run_main(self,env,*,snapshot=EXPECTED,error=None):
        output=io.StringIO()
        @contextmanager
        def opened(request,timeout):
            self.assertTrue(request.full_url.endswith('/rpc/hof_native_cancellation_schema_snapshot'))
            self.assertEqual(request.data,b'{}');self.assertEqual(request.method,'POST')
            self.assertNotIn('Authorization',request.headers)  # Existing modern secret transport.
            if error:raise error
            yield io.StringIO(json.dumps(snapshot))
        with patch.dict(module.os.environ,env,clear=True),patch.object(module,'fetch_readiness',return_value=BASE),patch.object(module,'urlopen',side_effect=opened) as calls,redirect_stderr(output),redirect_stdout(output):
            status=module.main([])
        return status,output.getvalue(),calls.call_count

    def test_disabled_feature_does_not_require_new_schema_or_billing_key_or_probe(self):
        status,_,calls=self.run_main({key:value for key,value in ENV.items() if key!='STRIPE_SECRET_KEY'})
        self.assertEqual((status,calls),(0,0))

    def test_enabled_feature_requires_exact_metadata_before_success(self):
        env={**ENV,'ENABLE_NATIVE_BILLING_CANCELLATION':'true'}
        status,output,calls=self.run_main(env);self.assertEqual((status,calls),(0,1));self.assertNotIn(ENV['STRIPE_SECRET_KEY'],output)
        status,output,calls=self.run_main(env,snapshot={**EXPECTED,'routine':None});self.assertEqual((status,calls),(1,1));self.assertIn('routine',output)
        status,output,calls=self.run_main(env,error=ValueError('PRIVATE_PROVIDER_OR_CREDENTIAL'))
        self.assertEqual((status,calls),(2,1));self.assertNotIn('PRIVATE',output)

    def test_enabled_missing_key_fails_before_metadata_request(self):
        env={**ENV,'ENABLE_NATIVE_BILLING_CANCELLATION':'true','STRIPE_SECRET_KEY':''}
        status,output,calls=self.run_main(env);self.assertEqual((status,calls),(2,0));self.assertIn('STRIPE_SECRET_KEY',output)

    def test_pulled_environment_feature_values_are_used_without_printing_them(self):
        with tempfile.TemporaryDirectory() as directory:
            path=Path(directory)/'.env.production.local'
            path.write_text('\n'.join(key+'='+value for key,value in {**ENV,'ENABLE_NATIVE_BILLING_CANCELLATION':'true'}.items()))
            output=io.StringIO()
            with patch.dict(module.os.environ,{},clear=True),patch.object(module,'fetch_readiness',return_value=BASE),patch.object(module,'fetch_cancellation_readiness',return_value=[]) as call,redirect_stdout(output):
                self.assertEqual(module.main(['--env-file',str(path)]),0)
            call.assert_called_once_with(ENV['SUPABASE_URL'],ENV['SUPABASE_SERVICE_ROLE_KEY'])
            self.assertNotIn(ENV['SUPABASE_SERVICE_ROLE_KEY'],output.getvalue())

    def test_base_failure_and_exception_do_not_emit_private_exception_details(self):
        output=io.StringIO()
        with patch.dict(module.os.environ,ENV,clear=True),patch.object(module,'fetch_readiness',side_effect=ValueError('PRIVATE_SECRET_URL')),redirect_stderr(output):
            self.assertEqual(module.main([]),2)
        self.assertNotIn('PRIVATE',output.getvalue())


if __name__=='__main__':unittest.main()
