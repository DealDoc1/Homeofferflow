"""Exact ownership/reservation metadata gate, never reads or mutates purchases."""
from copy import deepcopy
import json
import unittest
from urllib.error import HTTPError
from scripts.check_store_purchase_schema_snapshot import compare
from scripts import check_production_schema_readiness as module
from tests import test_subscription_checkout_schema_readiness as checkout_tests

EXPECTED=json.loads(module.STORE_PURCHASE_CONTRACT.read_text())


class StorePurchaseReadinessTests(unittest.TestCase):
    def probe(self,**options):
        return checkout_tests.CheckoutReadinessTests().probe(**options)

    def test_gate_is_mandatory_and_read_only_after_exact_parent_checkout(self):
        result,requests=self.probe()
        self.assertTrue(result['ready']);self.assertEqual(result['missing'],[])
        self.assertEqual(len(requests),13)
        request=requests[-1]
        self.assertTrue(request.full_url.endswith('/hof_store_purchase_schema_snapshot'))
        self.assertEqual(request.method,'POST');self.assertEqual(request.data,b'{}')
        self.assertEqual(request.headers['Apikey'],'sb_secret_fictional')
        self.assertNotIn('Authorization',request.headers)
        self.assertFalse(any('/hof_reserve_native' in item.full_url or '/hof_begin_native' in item.full_url for item in requests))

    def test_parent_or_base_failure_does_not_probe_store_or_mutate(self):
        for options in ({'base_ready':False},{'snapshot':{'contract':'hof-subscription-checkout-schema-v1'}}):
            result,requests=self.probe(**options)
            self.assertFalse(result['ready'])
            self.assertFalse(any('hof_store_purchase_schema_snapshot' in item.full_url for item in requests))

    def test_every_table_identity_privacy_grant_constraint_index_and_trigger_is_exact(self):
        self.assertEqual(compare(EXPECTED,EXPECTED),[])
        for index,table in enumerate(EXPECTED['tables']):
            for field in table:
                changed=deepcopy(EXPECTED);changed['tables'][index][field]=None
                with self.subTest(table=table['name'],field=field):
                    self.assertIn('tables',compare(changed,EXPECTED))
                    result,_=self.probe(store_snapshot=changed)
                    self.assertFalse(result['ready']);self.assertIn('store-purchase:tables',result['missing'])

    def test_every_routine_body_identity_language_security_settings_and_grant_is_exact(self):
        for index,routine in enumerate(EXPECTED['routines']):
            for field in routine:
                changed=deepcopy(EXPECTED);changed['routines'][index][field]=None
                with self.subTest(routine=routine['name'],field=field):self.assertIn('routines',compare(changed,EXPECTED))

    def test_effective_subscription_legacy_fields_and_old_schema_version_fail_closed(self):
        self.assertEqual(len(EXPECTED['tables']),9)
        self.assertEqual(len(EXPECTED['routines']),29)
        self.assertEqual({item['name'] for item in EXPECTED['legacyFields']},
                         {'role','plan','packet_limit','trial_ends_at','current_period_end','cancel_at_period_end','cancel_at'})
        for index,row in enumerate(EXPECTED['legacyFields']):
            for field in row:
                changed=deepcopy(EXPECTED);changed['legacyFields'][index][field]=None
                with self.subTest(column=row['name'],field=field):
                    self.assertIn('legacyFields',compare(changed,EXPECTED))
                    result,_=self.probe(store_snapshot=changed)
                    self.assertFalse(result['ready']);self.assertIn('store-purchase:legacyFields',result['missing'])
        for previous in ('hof-store-purchase-schema-v1','hof-store-purchase-schema-v2','hof-store-purchase-schema-v3','hof-store-purchase-schema-v4','hof-store-purchase-schema-v5','hof-store-purchase-schema-v6','hof-store-purchase-schema-v7','hof-store-purchase-schema-v8','hof-store-purchase-schema-v9','hof-store-purchase-schema-v10','hof-store-purchase-schema-v11','hof-store-purchase-schema-v12'):
            with self.assertRaises(ValueError):compare({**EXPECTED,'contract':previous},EXPECTED)

    def test_missing_unknown_overloads_or_client_snapshot_rights_fail_with_safe_labels(self):
        for field in EXPECTED:
            if field=='contract':continue
            changed=deepcopy(EXPECTED);changed.pop(field)
            self.assertIn(field,compare(changed,EXPECTED))
        for field,value in (('routineOverloads',['unexpected']),('snapshotPermissions',{'anon':True})):
            changed=deepcopy(EXPECTED);changed[field]=value
            result,_=self.probe(store_snapshot=changed)
            self.assertIn('store-purchase:'+field,result['missing'])
        self.assertIn('unexpected_fields',compare({**EXPECTED,'unreviewed':True},EXPECTED))
        for value in (None,[],{}, {'contract':'wrong'}):
            with self.assertRaises(ValueError):compare(value,EXPECTED)

    def test_missing_endpoint_or_transport_error_is_not_readiness_or_legacy_fallback(self):
        for code in (401,404,503):
            with self.assertRaises(HTTPError):
                self.probe(store_failure=HTTPError('https://private.invalid',code,'PRIVATE',{},None))


if __name__=='__main__':unittest.main()
