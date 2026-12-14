"""Mandatory checkout metadata release gate; no live requests or billing data."""
from contextlib import contextmanager, redirect_stdout, redirect_stderr
from copy import deepcopy
import io
import json
import unittest
from unittest.mock import patch
from urllib.error import HTTPError

from scripts import check_production_schema_readiness as module
from scripts.check_subscription_checkout_schema_snapshot import compare

EXPECTED=json.loads(module.CHECKOUT_CONTRACT.read_text())


class CheckoutReadinessTests(unittest.TestCase):
    def probe(self,snapshot=EXPECTED,*,failure=None,base_ready=True,store_snapshot=None,store_failure=None):
        requests=[]
        @contextmanager
        def opened(request,timeout):
            requests.append(request)
            name=request.full_url.rsplit('/',1)[-1]
            contracts={
                'hof_seller_disclosure_schema_readiness':module.EXPECTED_CONTRACT,
                'hof_purchase_disclosure_schema_readiness':'homeofferflow-purchase-disclosure-v1',
                'hof_rental_source_schema_readiness':'homeofferflow-rental-source-schema-v1',
                'hof_release_schema_readiness':'homeofferflow-release-schema-v1'}
            files={'hof_custom_document_package_schema_snapshot':module.CUSTOM_PACKAGE_CONTRACT,
                'hof_signing_source_reservation_schema_snapshot':module.SIGNING_SOURCE_CONTRACT,
                'hof_disclosure_signing_reservation_schema_snapshot':module.DISCLOSURE_SIGNING_CONTRACT}
            if name=='hof_subscription_checkout_schema_snapshot':
                self.assertEqual(request.method,'POST');self.assertEqual(request.data,b'{}')
                self.assertEqual(request.headers['Apikey'],'sb_secret_fictional')
                self.assertNotIn('Authorization',request.headers)
                if failure:raise failure
                value=deepcopy(snapshot)
            elif name=='hof_store_purchase_schema_snapshot':
                if store_failure:raise store_failure
                value=json.loads(module.STORE_PURCHASE_CONTRACT.read_text()) if store_snapshot is None else deepcopy(store_snapshot)
            elif name in files:value=json.loads(files[name].read_text())
            elif name in contracts:
                value={'contract':contracts[name],'ready':base_ready,'missing':[],
                    'sale_listing_ready':True,'lease_listing_ready':True}
            elif name=='hof_listing_workspace_creation_schema_ready':value=True
            else:
                self.assertTrue(request.full_url.endswith('limit=0'))
                value=[]
            yield io.StringIO(json.dumps(value))
        with patch.object(module,'urlopen',side_effect=opened):
            return module.fetch_readiness('https://fixture.invalid','sb_secret_fictional'),requests

    def test_checkout_snapshot_is_mandatory_after_existing_prerequisites(self):
        result,requests=self.probe()
        self.assertTrue(result['ready']);self.assertEqual(result['missing'],[])
        self.assertEqual(len(requests),13)
        self.assertTrue(requests[-2].full_url.endswith('/hof_subscription_checkout_schema_snapshot'))
        self.assertTrue(requests[-1].full_url.endswith('/hof_store_purchase_schema_snapshot'))
        self.assertFalse(any('reserve_subscription' in r.full_url or 'close_subscription' in r.full_url for r in requests))

    def test_failed_base_does_not_dispatch_or_mutate_checkout(self):
        result,requests=self.probe(base_ready=False)
        self.assertFalse(result['ready']);self.assertEqual(len(requests),1)

    def test_missing_fields_and_unreviewed_fields_cannot_pass(self):
        self.assertEqual(compare(EXPECTED,EXPECTED),[])
        for field in EXPECTED:
            if field=='contract':continue
            altered=deepcopy(EXPECTED);altered.pop(field)
            with self.subTest(field=field):self.assertIn(field,compare(altered,EXPECTED))
        self.assertIn('unexpected_fields',compare({**EXPECTED,'unreviewed':True},EXPECTED))
        for value in (None,[],{'contract':'wrong'}):
            with self.assertRaises(ValueError):compare(value,EXPECTED)
        with self.assertRaises(ValueError):compare(EXPECTED,{})

    def test_absent_schema_and_security_or_ownership_drift_block_release_with_fixed_labels(self):
        for field in ('exists','routines','routineOverloads','subscriptionLookup','indexes','constraints','columns','permissions','snapshotPermissions','triggers'):
            value=deepcopy(EXPECTED);value[field]=False if field=='exists' else None
            result,_=self.probe(value)
            self.assertFalse(result['ready'])
            self.assertIn('subscription-checkout:'+field,result['missing'])

    def test_exact_routine_bodies_security_language_settings_grants_are_required(self):
        for index in range(len(EXPECTED['routines'])):
            for field,value in (('securityDefiner',True),('bodyMd5','0'*32),('settings',['search_path=public']),('grants',[]),('language','unreviewed')):
                altered=deepcopy(EXPECTED);altered['routines'][index][field]=value
                self.assertIn('routines',compare(altered,EXPECTED))

    def test_missing_snapshot_endpoint_is_an_error_instead_of_success_or_legacy_fallback(self):
        with self.assertRaises(HTTPError):
            self.probe(failure=HTTPError('https://private.invalid',404,'PRIVATE_CREDENTIAL',{},None))

    def test_main_reports_sanitized_failure_and_never_prints_metadata_or_provider_details(self):
        output=io.StringIO()
        with patch.dict(module.os.environ,{'SUPABASE_URL':'https://fixture.invalid','SUPABASE_SERVICE_ROLE_KEY':'sb_secret_fictional'},clear=True),patch.object(module,'fetch_readiness',side_effect=ValueError('PRIVATE_CREDENTIAL')),redirect_stderr(output),redirect_stdout(output):
            self.assertEqual(module.main([]),2)
        self.assertNotIn('PRIVATE',output.getvalue());self.assertNotIn('sb_secret_fictional',output.getvalue())


if __name__=='__main__':unittest.main()
