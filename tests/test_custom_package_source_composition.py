"""Offline approved-source exercise of the actual custom-package API renderer."""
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
from lib.representation_package import compose_representation_package
from lib.txr_1507 import render_txr_1507, build_signwell_fields_txr1507
from lib.txr_1506 import render_txr_1506, build_signwell_fields_txr1506
from tests.test_custom_document_package_drafts import API


@unittest.skipUnless(os.environ.get('HOF_BUYER_QA_SOURCE_DIR'), 'Private sources not supplied')
class CustomPackageSourceCompositionTests(unittest.TestCase):
    def test_actual_api_composes_all_signer_branches_and_keeps_default_renderer_unchanged(self):
        sources = load_sources(Path(os.environ['HOF_BUYER_QA_SOURCE_DIR']),
                               os.environ['HOF_BUYER_QA_IABS_SHA256'])
        brokerage = {'legal_name': 'Fictional QA Brokerage', 'license_number': '0000000'}
        profile = {'name': 'Fictional QA Associate', 'license_number': '0000000'}
        user = {'id': 'agent-qa'}
        package_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
        agreement_id = '11111111-1111-4111-8111-111111111111'
        client_class = API.httpx.AsyncClient
        receipts = {}
        for case in CASES:
            with self.subTest(case=case):
                agreement_data, notice, roles = case_data(case)
                names = [' '.join(name.split())[:180].rstrip() for name in agreement_data['client_names']]
                agreement_data['client_names'] = names
                notice['client_names'] = names
                agreement_data['purchase_percentage'] = '3'
                notice.update(consumer_role='buyer', notice_acknowledgment=True)
                related = {**notice, 'form_code': 'TXR-1506', 'form_source_id': 'notice-source',
                           'source_revision': 'qa-notice-v1'}
                agreement_data['document_package'] = {
                    'documents': [related], 'include_agent_iabs': True,
                    'iabs_profile_document_id': 'qa-iabs', 'iabs_profile_updated_at': 'qa-iabs-v1'}
                row = {'id': agreement_id, 'agent_user_id': user['id'], 'brokerage_id': 'qa-broker',
                       'form_code': 'TXR-1507', 'form_source_id': 'primary-source',
                       'source_revision': 'qa-primary-v1', 'client_names': names,
                       'agreement_data': agreement_data, 'status': 'draft', 'signwell_document_id': None}
                package = {'id': package_id, 'status': 'draft', 'transaction_type': 'buyer',
                           'document_codes': ['TXR-1507', 'TXR-1506', 'IABS'],
                           'client_info': {'parties': [{'name': name, 'email': f'qa-{i}@example.test'}
                                                     for i, name in enumerate(names)],
                                           'profileDocuments': {'IABS': {'id': 'qa-iabs', 'updatedAt': 'qa-iabs-v1'}}}}
                async def read(query):
                    if query.startswith('hof_custom_document_packages?'):
                        return [package]
                    if query.startswith('hof_standalone_agreements?'):
                        return [row]
                    if query.startswith('hof_brokerage_form_sources?'):
                        primary = 'id=eq.primary-source&' in query
                        return [{'id': 'primary-source' if primary else 'notice-source',
                                 'source_revision': 'qa-primary-v1' if primary else 'qa-notice-v1',
                                 'storage_bucket': 'qa-sources',
                                 'storage_path': 'primary.pdf' if primary else 'notice.pdf'}]
                    raise AssertionError('Unexpected database query')
                requested = []
                def transport(request):
                    requested.append(request.url.path)
                    values = {'/storage/v1/object/qa-sources/primary.pdf': sources['TXR1507'],
                              '/storage/v1/object/qa-sources/notice.pdf': sources['TXR1506'],
                              '/storage/v1/object/agent-documents/agent-qa/iabs.pdf': sources['IABS']}
                    if request.method != 'GET' or request.url.path not in values:
                        raise AssertionError('Unexpected network operation')
                    return API.httpx.Response(200, content=values[request.url.path])
                recipients = [{'id': role, 'name': names[i] if i < len(names) else 'QA Professional',
                               'email': f'qa-{i}@example.test'} for i, role in enumerate(roles)]
                with patch.object(API, 'SUPABASE_URL', 'https://offline.example.test'), \
                     patch.object(API, '_get', side_effect=read), \
                     patch.object(API, '_headers', return_value={}), \
                     patch.object(API, '_representation_professional_context', AsyncMock(return_value={
                         'brokerage': brokerage, 'profile': profile})), \
                     patch.object(API, '_standalone_signing_recipients', AsyncMock(return_value=recipients)), \
                     patch.object(API, '_agent_iabs_profile_record', AsyncMock(return_value={
                         'id': 'qa-iabs', 'updated_at': 'qa-iabs-v1', 'byte_size': len(sources['IABS'])})) as iabs, \
                     patch.object(API.httpx, 'AsyncClient', side_effect=lambda **kw: client_class(
                         **kw, transport=API.httpx.MockTransport(transport))):
                    payload = asyncio.run(API._prepare_agent_document_package_signing(
                        user, package_id, [agreement_id]))[3]
                    self.assertEqual(iabs.await_count, 2)
                    self.assertEqual(len(requested), 3)
                    for call in iabs.await_args_list:
                        self.assertEqual(call.args[0], user)
                        self.assertEqual(call.kwargs, {'expected_id': 'qa-iabs', 'expected_updated_at': 'qa-iabs-v1'})
                    with patch.object(API, '_append_representation_package', AsyncMock()) as append:
                        primary_only = asyncio.run(API._render_owned_representation_agreement(
                            user, row, for_signing=True))
                    append.assert_not_awaited()
                canonical = {**agreement_data, '_for_signing': True,
                             'compensation': {key: agreement_data.get(key, '') for key in (
                                 'purchase_percentage', 'purchase_flat_fee', 'lease_one_month_percentage',
                                 'lease_total_rents_percentage', 'lease_flat_fee')}}
                primary = render_txr_1507(sources['TXR1507'], canonical, brokerage, profile)
                rendered_notice = render_txr_1506(sources['TXR1506'], notice, brokerage)
                expected = compose_representation_package(
                    primary, build_signwell_fields_txr1507(canonical, client_count=len(names),
                        page_count=len(PdfReader(BytesIO(primary)).pages)),
                    rendered_notice, build_signwell_fields_txr1506(notice, client_count=len(names),
                        page_count=len(PdfReader(BytesIO(rendered_notice)).pages)), recipients=roles,
                    information_documents=[('IABS', sources['IABS'])])
                rendered = base64.b64decode(payload['files'][0]['file_base64'])
                actual_pages = PdfReader(BytesIO(rendered)).pages
                expected_pages = PdfReader(BytesIO(expected.pdf)).pages
                self.assertEqual(len(actual_pages), len(expected_pages))
                self.assertEqual([page.get_contents().get_data() for page in actual_pages],
                                 [page.get_contents().get_data() for page in expected_pages])
                self.assertEqual([page.get_contents().get_data() for page in PdfReader(BytesIO(primary_only)).pages],
                                 [page.get_contents().get_data() for page in PdfReader(BytesIO(primary)).pages])
                self.assertEqual(payload['fields'], expected.fields)
                self.assertEqual(payload['recipients'], recipients)
                self.assertFalse(payload['apply_signing_order'])
                self.assertTrue(all(f['page'] < expected.manifest['iabs_start_page'] for f in payload['fields'][0]))
                receipts[case] = {'pages': len(actual_pages), 'fields': len(payload['fields'][0]),
                                  'manifest': expected.manifest, 'sha256': sha256(rendered).hexdigest()}
                output = os.environ.get('HOF_CUSTOM_PACKAGE_REVIEW_DIR')
                if output:
                    from scripts.qa.prepare_buyer_representation_package import field_guide
                    directory = Path(output)
                    self.assertFalse(any((p / '.git').exists() for p in (directory, *directory.parents)))
                    directory.mkdir(mode=0o700, parents=True, exist_ok=True)
                    for suffix, data in [('unsigned', rendered), ('field-guide', field_guide(expected))]:
                        path = directory / f'{case}-{suffix}.pdf'
                        with path.open('xb') as stream:
                            path.chmod(0o600)
                            stream.write(data)
        output = os.environ.get('HOF_CUSTOM_PACKAGE_REVIEW_DIR')
        if output and len(receipts) == len(CASES):
            path = Path(output) / 'manifest.json'
            with path.open('x') as stream:
                path.chmod(0o600)
                json.dump({'cases': receipts, 'provider_requests': 0}, stream, indent=2)
