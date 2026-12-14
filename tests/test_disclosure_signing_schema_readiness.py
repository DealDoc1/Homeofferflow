"""A release must verify private reservation data, routines and trigger semantics."""
from contextlib import contextmanager
from copy import deepcopy
import io
import json
from pathlib import Path
import unittest
from unittest.mock import patch
from urllib.error import HTTPError
from scripts.check_disclosure_signing_schema_snapshot import compare, CONTRACT
from tests import test_custom_package_release_readiness as fixtures

MODULE = fixtures.MODULE
EXPECTED = json.loads(MODULE.DISCLOSURE_SIGNING_CONTRACT.read_text())
ROOT = Path(__file__).resolve().parents[1]


class DisclosureSigningSchemaTests(unittest.TestCase):
    def test_exact_contract_and_absent_table(self):
        self.assertEqual(compare(EXPECTED, EXPECTED), [])
        self.assertEqual(compare({'contract': CONTRACT, 'exists': False}, EXPECTED),
                         ['table:hof_disclosure_signing_reservations'])

    def test_trigger_routine_acl_index_and_column_drift_cannot_pass(self):
        for key in sorted(set(EXPECTED) - {'contract', 'exists'}):
            snapshot = deepcopy(EXPECTED)
            snapshot[key] = None
            with self.subTest(key=key): self.assertIn(key, compare(snapshot, EXPECTED))
        snapshot = deepcopy(EXPECTED); snapshot['unexpected'] = True
        self.assertIn('unexpected_fields', compare(snapshot, EXPECTED))
        with self.assertRaises(ValueError): compare({}, EXPECTED)
        with self.assertRaises(ValueError): compare(EXPECTED, {})

    def probe(self, source_snapshot, failure=None):
        requests = []
        @contextmanager
        def open_response(request, timeout):
            requests.append(request)
            endpoint = request.full_url.rsplit('/', 1)[-1]
            if endpoint == 'hof_disclosure_signing_reservation_schema_snapshot':
                if failure: raise failure
                self.assertEqual(request.data, b'{}')
                self.assertEqual(request.method, 'POST')
                body = source_snapshot
            elif endpoint == 'hof_signing_source_reservation_schema_snapshot':
                body = json.loads(MODULE.SIGNING_SOURCE_CONTRACT.read_text())
            elif endpoint == 'hof_store_purchase_schema_snapshot':
                body = json.loads(MODULE.STORE_PURCHASE_CONTRACT.read_text())
            elif endpoint == 'hof_subscription_checkout_schema_snapshot':
                body = json.loads(MODULE.CHECKOUT_CONTRACT.read_text())
            elif endpoint == 'hof_custom_document_package_schema_snapshot':
                body = json.loads(MODULE.CUSTOM_PACKAGE_CONTRACT.read_text())
            elif endpoint == 'hof_listing_workspace_creation_schema_ready': body = True
            elif '/rpc/' in request.full_url:
                contracts = {'hof_seller_disclosure_schema_readiness': MODULE.EXPECTED_CONTRACT,
                             'hof_purchase_disclosure_schema_readiness': 'homeofferflow-purchase-disclosure-v1',
                             'hof_rental_source_schema_readiness': 'homeofferflow-rental-source-schema-v1',
                             'hof_release_schema_readiness': 'homeofferflow-release-schema-v1'}
                body = {'contract': contracts[endpoint], 'ready': True, 'missing': [],
                        'sale_listing_ready': True, 'lease_listing_ready': True}
            else:
                self.assertTrue(request.full_url.endswith('limit=0'))
                body = []
            yield io.StringIO(json.dumps(body))
        with patch.object(MODULE, 'urlopen', side_effect=open_response):
            return MODULE.fetch_readiness('https://offline.example.test', 'sb_secret_fictional'), requests

    def test_deployment_gate_requires_exact_reservation_contract(self):
        result, requests = self.probe(EXPECTED)
        self.assertTrue(result['ready'])
        self.assertEqual(len(requests), 13)
        for key in ('routines', 'guardTrigger', 'permissions', 'privateSchema'):
            changed = deepcopy(EXPECTED); changed[key] = None
            with self.subTest(key=key):
                result, _ = self.probe(changed)
                self.assertFalse(result['ready'])
                self.assertIn('disclosure-signing:' + key, result['missing'])
        result, _ = self.probe({'contract': CONTRACT, 'exists': False})
        self.assertFalse(result['ready'])

    def test_missing_rpc_and_malformed_response_refuse_release(self):
        with self.assertRaises(HTTPError):
            self.probe(None, HTTPError('https://offline.example.test', 404, 'not installed', {}, None))
        with self.assertRaises(ValueError): self.probe({'contract': 'wrong'})

    def test_snapshot_routine_uses_exact_catalog_only_query(self):
        migration = (ROOT / 'supabase/migrations/20261206053319_disclosure_signing_reservations.sql').read_text()
        query = (ROOT / 'scripts/sql/disclosure_signing_reservation_schema_snapshot.sql').read_text()
        self.assertEqual(migration.split('as $snapshot$\n', 1)[1].split('$snapshot$;', 1)[0].strip(), query.strip())
        self.assertNotIn('from public.hof_seller_disclosure_drafts', query.lower())
        self.assertNotIn('from public.hof_disclosure_signing_reservations', query.lower())
        self.assertIn('pg_catalog.pg_get_functiondef', query)
        self.assertIn('pg_catalog.pg_get_triggerdef', query)


if __name__ == '__main__':
    unittest.main()
