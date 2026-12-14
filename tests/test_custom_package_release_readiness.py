"""Production deployment must check the exact private package schema contract."""
from contextlib import contextmanager
from copy import deepcopy
import importlib.util
import io
import json
from pathlib import Path
import unittest
from unittest.mock import patch
from urllib.error import HTTPError

ROOT = Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location('package_release_readiness', ROOT / 'scripts/check_production_schema_readiness.py')
MODULE = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(MODULE)
EXPECTED = json.loads(MODULE.CUSTOM_PACKAGE_CONTRACT.read_text())
MIGRATION = ROOT / 'supabase/migrations/20261205021444_custom_document_package_schema_snapshot.sql'


class CustomPackageReleaseReadinessTests(unittest.TestCase):
    def run_probe(self, snapshot, failure=None):
        requests = []
        @contextmanager
        def open_response(request, timeout):
            requests.append(request)
            endpoint = request.full_url.rsplit('/', 1)[-1]
            contracts = {
                'hof_seller_disclosure_schema_readiness': MODULE.EXPECTED_CONTRACT,
                'hof_purchase_disclosure_schema_readiness': 'homeofferflow-purchase-disclosure-v1',
                'hof_rental_source_schema_readiness': 'homeofferflow-rental-source-schema-v1',
                'hof_release_schema_readiness': 'homeofferflow-release-schema-v1',
            }
            if endpoint in contracts:
                body = {'contract': contracts[endpoint], 'ready': True, 'missing': [],
                        'sale_listing_ready': True, 'lease_listing_ready': True}
            elif endpoint == 'hof_listing_workspace_creation_schema_ready':
                body = True
            elif endpoint == 'hof_store_purchase_schema_snapshot':
                body = json.loads(MODULE.STORE_PURCHASE_CONTRACT.read_text())
            elif endpoint == 'hof_subscription_checkout_schema_snapshot':
                body = json.loads(MODULE.CHECKOUT_CONTRACT.read_text())
            elif endpoint == 'hof_disclosure_signing_reservation_schema_snapshot':
                body = json.loads(MODULE.DISCLOSURE_SIGNING_CONTRACT.read_text())
            elif endpoint == 'hof_signing_source_reservation_schema_snapshot':
                body = json.loads(MODULE.SIGNING_SOURCE_CONTRACT.read_text())
            elif endpoint == 'hof_custom_document_package_schema_snapshot':
                if failure: raise failure
                self.assertEqual(request.method, 'POST')
                self.assertEqual(request.data, b'{}')
                body = snapshot
            else:
                self.assertEqual(request.method, 'GET')
                self.assertTrue(request.full_url.endswith('limit=0'))
                body = []
            yield io.StringIO(json.dumps(body))
        with patch.object(MODULE, 'urlopen', side_effect=open_response):
            return MODULE.fetch_readiness('https://offline.example.test', 'sb_secret_fictional'), requests

    def test_reviewed_contract_satisfies_the_additional_production_gate(self):
        result, requests = self.run_probe(EXPECTED)
        self.assertTrue(result['ready'])
        self.assertEqual(result['missing'], [])
        self.assertEqual(len(requests), 13)
        self.assertTrue(any(request.full_url.endswith('/rpc/hof_disclosure_signing_reservation_schema_snapshot') for request in requests))
        self.assertTrue(requests[-1].full_url.endswith('/rpc/hof_store_purchase_schema_snapshot'))

    def test_missing_table_and_permission_index_or_constraint_drift_are_not_ready(self):
        absent = {'contract': 'hof-custom-package-schema-v1', 'exists': False}
        permissions = deepcopy(EXPECTED)
        permissions['permissions']['authenticated']['SELECT'] = True
        indexes = deepcopy(EXPECTED)
        indexes['indexes'] = []
        constraints = deepcopy(EXPECTED)
        constraints['constraints'][0]['validated'] = False
        for snapshot, marker in [(absent, 'table:hof_custom_document_packages'),
                                 (permissions, 'permissions'), (indexes, 'indexes'),
                                 (constraints, 'constraints')]:
            with self.subTest(marker=marker):
                result, _ = self.run_probe(snapshot)
                self.assertFalse(result['ready'])
                self.assertIn('custom-package:' + marker, result['missing'])

    def test_invalid_snapshot_or_missing_routine_fails_closed(self):
        for snapshot in (None, [], {'contract': 'private-untrusted-value'}):
            with self.subTest(snapshot=type(snapshot).__name__), self.assertRaises(ValueError):
                self.run_probe(snapshot)
        with self.assertRaises(HTTPError):
            self.run_probe(None, HTTPError('https://offline.example.test', 404, 'Not Found', {}, None))

    def test_snapshot_routine_and_standalone_audit_use_the_same_read_only_query(self):
        sql = MIGRATION.read_text()
        self.assertEqual(sql.split('as $schema$\n', 1)[1].split('$schema$;', 1)[0],
                         (ROOT / 'scripts/sql/custom_document_package_schema_snapshot.sql').read_text())
        self.assertIn('security invoker', sql)
        self.assertIn('set search_path = pg_catalog', sql)
        for role in ('public', 'anon', 'authenticated'):
            self.assertIn('revoke all on function public.hof_custom_document_package_schema_snapshot() from ' + role, sql)
        self.assertIn('grant execute on function public.hof_custom_document_package_schema_snapshot() to service_role', sql)
