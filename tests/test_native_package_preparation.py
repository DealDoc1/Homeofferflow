from copy import deepcopy
from unittest import IsolatedAsyncioTestCase
from unittest.mock import AsyncMock, patch

from lib import native_package_preparation as preparation
from tests.test_native_document_packages import OWNER, PACKAGE, REFERENCE, STAMP, API, Store

FORM = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'


def package_row():
    return {'id': PACKAGE, 'agent_user_id': OWNER, 'client_request_id': REFERENCE, 'transaction_type': 'buyer',
            'document_codes': ['TXR-1507', 'TXR-1506'], 'client_info': {'parties': [{'name': 'QA Buyer', 'email': 'qa@example.test', 'role': 'buyer'}], 'propertyAddress': ''},
            'version': 1, 'status': 'draft', 'created_at': STAMP, 'updated_at': STAMP, 'sent_at': None,
            'signwell_document_id': None, 'signwell_delivery_journal': None}


def form_row():
    return {'id': FORM, 'agent_user_id': OWNER, 'form_code': 'TXR-1507', 'form_source_id': REFERENCE,
            'source_revision': 'fictional', 'brokerage_id': REFERENCE, 'client_names': ['QA Buyer'], 'status': 'draft',
            'updated_at': STAMP, 'signwell_document_id': None,
            'agreement_data': {'document_package': {'documents': [{'form_code': 'TXR-1506', 'form_source_id': REFERENCE}]}}}


def request(action='get_native_document_package_preparation'):
    return {'action': action, 'nativePackageDraftVersion': 1, 'packageId': PACKAGE, 'expectedVersion': 1}


class NativePreparationTests(IsolatedAsyncioTestCase):
    def setUp(self):
        self.store = Store(); self.store.rows = [package_row()]
        self.forms = [form_row()]

    async def inventory(self, user, **options):
        async def read(path):
            self.assertIn('agent_user_id=eq.' + OWNER, path)
            return deepcopy(self.forms) if path.startswith('hof_standalone_agreements?') else []
        with patch.object(API, '_get', read):
            return await API._list_agent_document_package_prepared_drafts(user, **options)

    async def describe(self, data=None, inventory=None):
        return await preparation.describe({'id': OWNER}, data or request(), read_rows=self.store.read,
                                          list_prepared=inventory or self.inventory)

    async def validate(self, ids=None, validate=None):
        data = {**request('validate_native_document_package_preparation'), 'agreementIds': [FORM] if ids is None else ids, 'disclosureIds': []}
        async def actual(user, package_id, ids, **options):
            with patch.object(API, '_get', AsyncMock(side_effect=[deepcopy(self.store.rows), deepcopy(self.forms)])):
                return await API._validate_agent_document_package_agreements(user, package_id, ids, **options)
        return await preparation.validate({'id': OWNER}, data, read_rows=self.store.read, validate_prepared=validate or actual)

    async def test_actual_owned_inventory_preserves_packet_contents_and_omits_private_terms(self):
        result = await self.describe()
        self.assertTrue(result['canPrepare']); self.assertTrue(result['selectionValid'])
        self.assertEqual(result['candidates'][0]['documentCodes'], ['TXR-1507', 'TXR-1506'])
        self.assertEqual([row['code'] for row in result['documents']], ['TXR-1507', 'TXR-1506'])
        self.assertNotIn('agreement_data', repr(result)); self.assertNotIn('source_revision', repr(result))
        self.assertFalse(self.store.posts)

    async def test_mismatching_clients_and_unselected_packet_contents_are_excluded(self):
        self.forms[0]['client_names'] = ['Other QA']; self.assertEqual((await self.describe())['candidates'], [])
        self.forms[0] = form_row(); self.store.rows[0]['document_codes'] = ['TXR-1507']
        self.assertEqual((await self.describe())['candidates'], [])

    async def test_existing_reservations_remain_explicit_without_exposing_other_package_ids(self):
        rows = await self.inventory({'id': OWNER}, package_id=PACKAGE)
        rows[0]['signingAvailability'] = 'other_request'; rows[0]['privatePackageId'] = 'PRIVATE'
        result = await self.describe(inventory=AsyncMock(return_value=rows))
        self.assertEqual(result['candidates'][0]['signingAvailability'], 'other_request'); self.assertNotIn('PRIVATE', repr(result))

    async def test_changed_version_and_delivery_state_after_discovery_are_rejected(self):
        for change in [{'version': 2}, {'signwell_delivery_journal': {}}, {'signwell_document_id': 'fictional'}]:
            self.store.rows = [package_row()]
            async def race(*args, **kwargs): self.store.rows[0].update(change); return []
            with self.assertRaises(PermissionError): await self.describe(inventory=race)

    async def test_tracked_closed_invalid_selection_and_removed_codes_do_not_query_sources(self):
        for change in [{'status': 'signed'}, {'sent_at': STAMP}, {'signwell_delivery_journal': {}},
                       {'document_codes': ['TXR-2008']}, {'document_codes': ['TXR-9999']}]:
            self.store.rows = [{**package_row(), **change}]; lookup = AsyncMock()
            result = await self.describe(inventory=lookup); self.assertFalse(result['canPrepare']); self.assertFalse(result['candidates']); lookup.assert_not_awaited()
            self.assertEqual(result['documents'][0]['code'], self.store.rows[0]['document_codes'][0])

    async def test_actual_shared_compatibility_accepts_bundled_notice_and_rejects_incomplete_or_duplicate_contents(self):
        result = await self.validate(); self.assertTrue(result['compatible']); self.assertFalse(result['sent'])
        self.assertEqual(result['expectedVersion'], 1); self.assertEqual(result['agreementIds'], [FORM])
        self.forms[0]['agreement_data'] = {}
        with self.assertRaisesRegex(ValueError, 'every document'): await self.validate()
        self.forms = [form_row(), {**form_row(), 'id': REFERENCE, 'form_code': 'TXR-1506', 'agreement_data': {}}]
        with self.assertRaisesRegex(ValueError, 'more than once'): await self.validate([FORM, REFERENCE])

    async def test_compatibility_checks_same_clients_and_rechecks_package_after_validation(self):
        self.forms[0]['client_names'] = ['Other QA']
        with self.assertRaises(ValueError): await self.validate()
        async def race(*args, **kwargs):
            self.store.rows[0]['version'] = 2
            return {'packageId': PACKAGE, 'compatible': True, 'sent': False, 'combinedSigningAvailable': False}
        with self.assertRaises(PermissionError): await self.validate(validate=race)

    async def test_malformed_duplicate_or_untrusted_inventory_fails_closed(self):
        rows = await self.inventory({'id': OWNER}, package_id=PACKAGE)
        for values in [rows * 2, [{**rows[0], 'id': 'bad'}], [{**rows[0], 'updatedAt': 'bad'}],
                       [{**rows[0], 'signingAvailability': 'unknown'}], [{**rows[0], 'documentCodes': 'TXR-1507'}], rows * 201]:
            with self.assertRaises(RuntimeError): await self.describe(inventory=AsyncMock(return_value=values))

    async def test_authority_overrides_wrong_versions_and_missing_owner_never_query_inventory(self):
        lookup = AsyncMock()
        for change in [{'userId': OWNER}, {'expectedVersion': True}, {'nativePackageDraftVersion': 0}, {'expectedVersion': 0}]:
            with self.assertRaises(ValueError): await self.describe({**request(), **change}, inventory=lookup)
        with self.assertRaises(PermissionError): await self.describe({**request(), 'expectedVersion': 2}, inventory=lookup)
        self.store.rows[0]['agent_user_id'] = REFERENCE
        with self.assertRaises(PermissionError): await self.describe(inventory=lookup)
        lookup.assert_not_awaited()

    async def test_seller_disclosure_discovery_is_opted_in_and_keeps_combined_water_notice_contents(self):
        row = self.store.rows[0]; row['transaction_type'] = 'seller'
        row['document_codes'] = ['TREC-55-1', 'TREC-61-0']; row['client_info']['parties'][0]['role'] = 'seller'
        lookup = AsyncMock(return_value=[{'id': FORM, 'sourceKind': 'seller_disclosure', 'formCode': 'TREC-55-1',
            'documentCodes': row['document_codes'], 'clientNames': ['QA Buyer'], 'status': 'draft', 'updatedAt': STAMP,
            'propertyAddress': 'Fictional QA Road', 'signingAvailability': 'available'}])
        result = await self.describe(inventory=lookup)
        self.assertTrue(lookup.await_args.kwargs['include_disclosures'])
        self.assertEqual(result['candidates'][0]['sourceKind'], 'seller_disclosure')
        self.assertEqual(result['candidates'][0]['documentCodes'], ['TREC-55-1', 'TREC-61-0'])
