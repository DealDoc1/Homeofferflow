"""Actual licensed sources through separate-record package preparation, offline.

The bundled representation-packet test cannot detect a field array assigned to
the wrong provider file. Exercise both requested file orders and independent
continuation lengths. Optional private exports are unsigned review guides only.
"""
import asyncio
import base64
from hashlib import sha256
from io import BytesIO
import json
import os
from pathlib import Path
import unittest
from unittest.mock import AsyncMock, patch

from pypdf import PdfReader
from lib.buyer_representation_signing_qa import CASES, case_data, load_sources
from lib.representation_package import RepresentationPackage, compose_representation_package
from lib.txr_1507 import render_txr_1507, build_signwell_fields_txr1507
from lib.txr_1506 import render_txr_1506, build_signwell_fields_txr1506
from tests.test_custom_document_package_drafts import API


@unittest.skipUnless(os.environ.get('HOF_BUYER_QA_SOURCE_DIR'), 'Private sources not supplied')
class CustomPackageMultifileSourceTests(unittest.TestCase):
    def test_separate_source_records_keep_file_local_fields_in_both_orders(self):
        sources = load_sources(Path(os.environ['HOF_BUYER_QA_SOURCE_DIR']),
                               os.environ['HOF_BUYER_QA_IABS_SHA256'])
        user = {'id': 'agent-qa'}
        package_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
        ids = ['11111111-1111-4111-8111-111111111111',
               '22222222-2222-4222-8222-222222222222']
        brokerage = {'legal_name': 'Fictional QA Brokerage', 'license_number': '0000000'}
        profile = {'name': 'Fictional QA Associate', 'license_number': '0000000'}
        client_class = API.httpx.AsyncClient
        receipts = {}
        output = os.environ.get('HOF_MULTIFILE_REVIEW_DIR')
        directory = Path(output).resolve() if output else None
        if directory:
            self.assertFalse(any((p / '.git').exists() for p in (directory, *directory.parents)))
            directory.mkdir(mode=0o700, parents=True, exist_ok=False)

        for case in CASES:
            for reverse in (False, True):
                key = case + ('-notice-first' if reverse else '-agreement-first')
                with self.subTest(case=case, reverse=reverse):
                    agreement, notice, roles = case_data(case)
                    names = [' '.join(name.split())[:180].rstrip() for name in agreement['client_names']]
                    agreement.update(client_names=names, purchase_percentage='3')
                    notice.update(client_names=names, consumer_role='buyer', notice_acknowledgment=True)
                    rows = [dict(id=item_id, agent_user_id=user['id'], brokerage_id='qa-broker',
                                 form_code=code, form_source_id=source_id,
                                 source_revision='qa-' + source_id, client_names=names,
                                 agreement_data=data, status='draft', signwell_document_id=None)
                            for item_id, code, source_id, data in zip(
                                ids, ['TXR-1507', 'TXR-1506'], ['primary', 'notice'], [agreement, notice])]
                    selected = list(reversed(ids)) if reverse else ids
                    package = {'id': package_id, 'status': 'draft', 'transaction_type': 'buyer',
                               'document_codes': ['TXR-1507', 'TXR-1506', 'IABS'],
                               'client_info': {'parties': [{'name': name, 'email': f'qa-{i}@example.test'}
                                                         for i, name in enumerate(names)],
                                               'profileDocuments': {'IABS': {'id': 'qa-iabs', 'updatedAt': 'qa-v1'}}}}
                    queries, requests = [], []

                    async def read(query):
                        queries.append(query)
                        if query.startswith('hof_custom_document_packages?'):
                            return [package]
                        if query.startswith('hof_standalone_agreements?'):
                            return rows  # Deliberately not the requested order.
                        if query.startswith('hof_brokerage_form_sources?'):
                            source_id = 'primary' if 'id=eq.primary&' in query else 'notice'
                            return [{'id': source_id, 'source_revision': 'qa-' + source_id,
                                     'storage_bucket': 'qa-sources', 'storage_path': source_id + '.pdf'}]
                        raise AssertionError('Unexpected database operation')

                    def transport(request):
                        requests.append((request.method, request.url.path))
                        values = {'/storage/v1/object/qa-sources/primary.pdf': sources['TXR1507'],
                                  '/storage/v1/object/qa-sources/notice.pdf': sources['TXR1506']}
                        self.assertEqual(request.method, 'GET')
                        self.assertIn(request.url.path, values)
                        return API.httpx.Response(200, content=values[request.url.path])

                    recipients = [{'id': role, 'name': names[i] if i < len(names) else 'QA Professional',
                                   'email': f'qa-{i}@example.test'} for i, role in enumerate(roles)]
                    with patch.object(API, 'SUPABASE_URL', 'https://offline.example.test'), \
                         patch.object(API, '_get', AsyncMock(side_effect=read)), \
                         patch.object(API, '_headers', return_value={}), \
                         patch.object(API, '_representation_professional_context', AsyncMock(return_value={
                             'brokerage': brokerage, 'profile': profile})), \
                         patch.object(API, '_standalone_signing_recipients', AsyncMock(return_value=recipients)), \
                         patch.object(API, '_agent_iabs_profile_pdf', AsyncMock(return_value=(sources['IABS'], {}))) as iabs, \
                         patch.object(API.httpx, 'AsyncClient', side_effect=lambda **kw: client_class(
                             **kw, transport=API.httpx.MockTransport(transport))):
                        result = asyncio.run(API._prepare_agent_document_package_signing(user, package_id, selected))
                    payload = result[3]
                    self.assertEqual([row['id'] for row in result[2]], selected)
                    self.assertEqual(len(requests), 2)
                    self.assertTrue(all('agent_user_id=eq.agent-qa' in q for q in queries[:2]))
                    iabs.assert_awaited_once_with(user, expected_id='qa-iabs', expected_updated_at='qa-v1')
                    self.assertEqual(payload['recipients'], recipients)
                    self.assertFalse(payload['apply_signing_order'])
                    self.assertTrue(payload['draft'])
                    self.assertNotIn('checkbox_groups', payload)
                    self.assertEqual(len(payload['files']), 2)
                    self.assertEqual(len(payload['fields']), 2)
                    canonical = {**agreement, '_for_signing': True, 'compensation': {
                        field: agreement.get(field, '') for field in ('purchase_percentage', 'purchase_flat_fee',
                            'lease_one_month_percentage', 'lease_total_rents_percentage', 'lease_flat_fee')}}
                    raw = [render_txr_1507(sources['TXR1507'], canonical, brokerage, profile),
                           render_txr_1506(sources['TXR1506'], notice, brokerage)]
                    fields = [build_signwell_fields_txr1507(canonical, client_count=len(names),
                                  page_count=len(PdfReader(BytesIO(raw[0])).pages))[0],
                              build_signwell_fields_txr1506(notice, client_count=len(names),
                                  page_count=len(PdfReader(BytesIO(raw[1])).pages))[0]]
                    codes = ['TXR-1507', 'TXR-1506']
                    if reverse:
                        raw.reverse(); fields.reverse(); codes.reverse()
                    first = compose_representation_package(raw[0], [fields[0]], recipients=roles,
                                                           information_documents=[('IABS', sources['IABS'])])
                    expected_pdfs = [first.pdf, raw[1]]
                    expected_fields = [first.fields[0], fields[1]]
                    self.assertEqual(payload['fields'], expected_fields)
                    self.assertEqual(payload['metadata']['form_codes'], codes)
                    self.assertEqual(payload['metadata']['information_document_codes'], ['IABS'])
                    self.assertEqual(payload['metadata']['information_document_hashes'], {'IABS': sha256(sources['IABS']).hexdigest()})
                    self.assertTrue(all(f['page'] < first.manifest['iabs_start_page'] for f in payload['fields'][0]))
                    files = []
                    for index, (file, expected) in enumerate(zip(payload['files'], expected_pdfs)):
                        actual = base64.b64decode(file['file_base64'], validate=True)
                        actual_pages = PdfReader(BytesIO(actual)).pages
                        expected_pages = PdfReader(BytesIO(expected)).pages
                        self.assertEqual([p.get_contents().get_data() for p in actual_pages],
                                         [p.get_contents().get_data() for p in expected_pages])
                        self.assertEqual([list(p.mediabox) for p in actual_pages], [list(p.mediabox) for p in expected_pages])
                        self.assertTrue(all(1 <= f['page'] <= len(actual_pages) for f in payload['fields'][index]))
                        self.assertEqual(file['name'], 'HomeOfferFlow_' + codes[index].replace('-', '_') + '.pdf')
                        files.append({'code': codes[index], 'pages': len(actual_pages),
                                      'sha256': sha256(actual).hexdigest(), 'fields': payload['fields'][index]})
                        if directory:
                            from scripts.qa.prepare_buyer_representation_package import field_guide
                            guide = field_guide(RepresentationPackage(actual, [payload['fields'][index]], {}))
                            for suffix, content in [('unsigned', actual), ('field-guide', guide)]:
                                path = directory / f'{key}-{index + 1}-{suffix}.pdf'
                                with path.open('xb') as stream:
                                    path.chmod(0o600)
                                    stream.write(content)
                    receipts[key] = files
        if directory:
            with (directory / 'manifest.json').open('x') as stream:
                (directory / 'manifest.json').chmod(0o600)
                json.dump({'provider_requests': 0, 'cases': receipts}, stream, indent=2)
