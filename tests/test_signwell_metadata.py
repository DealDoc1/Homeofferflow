"""Provider schema regression without network or credential reads."""
import copy
from hashlib import sha256
import json
from types import SimpleNamespace
import unittest
from unittest.mock import AsyncMock, patch

from lib.signwell_metadata import provider_payload
from lib.signwell_delivery import request_fingerprint
from tests.test_signwell_send_contract import MODULE, USER, RECORD_ID


class MetadataEncodingTests(unittest.TestCase):
    def test_structured_package_values_are_strings_at_provider_boundary_only(self):
        metadata = {'source': 'HomeOfferFlow', 'form_codes': ['TXR-1507','TXR-1506'],
                    'source_revisions': ['approved-v1','approved-v2'],
                    'information_document_hashes': {'IABS':'a'*64},
                    'information_document_codes': ['IABS'], 'test_mode':'true',
                    'document_content_fingerprints':['b'*64,'c'*64]}
        payload = {'metadata':metadata, 'files':[{'file_base64':'unchanged'}], 'fields':[[{'y':321}]],
                   'recipients':[{'id':'1'}], 'draft':True, 'test_mode':True}
        original = copy.deepcopy(payload)
        wire = provider_payload(payload)
        self.assertTrue(all(isinstance(v,str) for v in wire['metadata'].values()))
        for key in ('form_codes','source_revisions','information_document_hashes','document_content_fingerprints'):
            self.assertEqual(json.loads(wire['metadata'][key]),metadata[key])
        self.assertEqual(payload,original)
        for key in ('files','fields','recipients','draft','test_mode'):
            self.assertEqual(wire[key],payload[key])
        self.assertEqual(provider_payload(wire),wire)

    def test_eight_document_fingerprints_remain_bound_without_exceeding_provider_limit(self):
        values = [str(i)*64 for i in range(8)]
        expected = 'sha256:'+sha256(json.dumps(values,separators=(',',':')).encode()).hexdigest()
        self.assertEqual(provider_payload({'metadata':{'fingerprints':values}})['metadata']['fingerprints'],expected)
        changed = values[:-1]+['changed']
        self.assertNotEqual(provider_payload({'metadata':{'fingerprints':changed}})['metadata']['fingerprints'],expected)

    def test_already_valid_flat_metadata_is_byte_equivalent(self):
        payload={'metadata':{'revision':'reviewed-v1','layout_sha256':'a'*64},'test_mode':True}
        self.assertEqual(json.dumps(provider_payload(payload)),json.dumps(payload))
        self.assertEqual(provider_payload({'draft':True}),{'draft':True})

    def test_hashes_are_deterministic_for_nested_key_order_and_unicode(self):
        self.assertEqual(provider_payload({'metadata':{'x':{'b':'Ü','a':1}}}),
                         provider_payload({'metadata':{'x':{'a':1,'b':'Ü'}}}))

    def test_bounds_and_invalid_values_fail_without_echoing_values(self):
        for metadata in (None,[],{'':1},{'a'*41:1},dict.fromkeys([str(i) for i in range(51)],'x'),
                         {'x':float('nan')},{'x':object()}):
            with self.subTest(kind=type(metadata).__name__), self.assertRaisesRegex(ValueError,'^The signing metadata is invalid.$'):
                provider_payload({'metadata':metadata})

    def test_preview_fingerprint_retains_structured_values_and_changes_with_terms(self):
        payload={'metadata':{'document_content_fingerprints':['a'*64,'b'*64]}}
        original=copy.deepcopy(payload); before=request_fingerprint(payload,{'package_id':'fixed'})
        provider_payload(payload)
        self.assertEqual(payload,original)
        self.assertEqual(request_fingerprint(payload,{'package_id':'fixed'}),before)
        payload['metadata']['document_content_fingerprints'][0]='c'*64
        self.assertNotEqual(request_fingerprint(payload,{'package_id':'fixed'}),before)


class MetadataHttpBoundaryTests(unittest.IsolatedAsyncioTestCase):
    async def test_actual_customer_adapter_encodes_create_and_send_while_retaining_internal_contract(self):
        payload={'metadata':{'form_codes':['TXR-1507','TXR-1506'],
                  'information_document_hashes':{'IABS':'a'*64},'hof_request_fingerprint':'f'*64},
                  'draft':True,'files':[{'file_base64':'untouched'}],'fields':[[{'y':100}]],
                  'recipients':[{'id':'1'}],'test_mode':True,'apply_signing_order':False}
        original=copy.deepcopy(payload);client=AsyncMock()
        client.post.return_value=SimpleNamespace(status_code=201,json=lambda:{'id':'fixed'})
        async def exercise(**callbacks):
            self.assertEqual(callbacks['payload'],original)
            await callbacks['create'](payload)
            await callbacks['send']('fixed',payload)
            return {'state':'sent'}
        record={'id':RECORD_ID,'updated_at':'2031-01-01T00:00:00Z'}
        with patch.object(MODULE,'_reserve_owned_signing_sources',AsyncMock()), \
             patch.object(MODULE.signwell_delivery,'deliver_verified_document',side_effect=exercise), \
             patch.object(MODULE.httpx,'AsyncClient') as factory:
            factory.return_value.__aenter__.return_value=client
            await MODULE._deliver_tracked_signwell_request(USER,'hof_custom_document_packages',record,
                        'signwell_delivery_journal',{},payload,{'package_id':RECORD_ID})
        self.assertEqual(client.post.await_count,2)
        for call in client.post.await_args_list:
            wire=call.kwargs['json']
            self.assertTrue(all(isinstance(v,str) for v in wire['metadata'].values()))
            self.assertEqual(json.loads(wire['metadata']['form_codes']),['TXR-1507','TXR-1506'])
            self.assertEqual(wire['metadata']['hof_request_fingerprint'],'f'*64)
        self.assertEqual(client.post.await_args_list[0].kwargs['json']['files'],original['files'])
        self.assertNotIn('files',client.post.await_args_list[1].kwargs['json'])
        self.assertEqual(payload,original)
