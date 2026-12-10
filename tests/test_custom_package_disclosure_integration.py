"""One package selects server-owned reviewed disclosure sources without changing maps."""
import asyncio
from copy import deepcopy
import unittest
from unittest.mock import AsyncMock, patch
from lib.seller_disclosure_explanations import RENDER_REVISION
from tests.test_custom_document_package_drafts import API
from tests.test_seller_disclosure_signing_boundary import draft_record, USER, DRAFT_ID
from tests.test_representation_package import pdf

PACKAGE = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
AGREEMENT = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'


def fixtures(water=False):
    disclosure = draft_record(sellers=1, water=water)
    disclosure.update(status='draft', updated_at='2026-12-06T00:00:00Z',
                      seller_review_attested=True, response_data={}, water_rights_data={})
    names = disclosure['seller_names']
    package = {'id': PACKAGE, 'transaction_type': 'seller', 'document_codes': ['TXR-1506', 'TREC-55-1']
               + (['TREC-61-0'] if water else []), 'status': 'draft',
               'client_info': {'parties': [{'name': names[0], 'email': 'qa@example.test'}],
                               'propertyAddress': disclosure['property_address']}}
    agreement = {'id': AGREEMENT, 'form_code': 'TXR-1506', 'agent_user_id': USER['id'],
                 'brokerage_id': disclosure['brokerage_id'], 'status': 'draft',
                 'updated_at': '2026-12-06T00:00:00Z', 'agreement_data': {},
                 'client_names': names, 'source_revision': 'qa-source'}
    return package, agreement, disclosure


class DisclosureIntegrationTests(unittest.TestCase):
    def load(self, package, agreement, disclosure, *, reviewed=True, agreement_ids=None, disclosure_ids=None):
        rows = [[package], [agreement], [disclosure]] if agreement_ids != [] else [[package], [disclosure]]
        with patch.object(API, '_get', AsyncMock(side_effect=rows)) as get, \
             patch.object(API, '_seller_reviews_complete_for_draft', AsyncMock(return_value=reviewed)):
            result = asyncio.run(API._load_agent_document_package_agreements(
                USER, PACKAGE, [AGREEMENT] if agreement_ids is None else agreement_ids,
                [DRAFT_ID] if disclosure_ids is None else disclosure_ids))
        return result, get

    def test_mixed_load_is_owner_scoped_and_codes_include_water_once(self):
        for water in (False, True):
            package, agreement, disclosure = fixtures(water)
            (_, _, rows), get = self.load(package, agreement, disclosure)
            self.assertEqual(rows[-1]['_hof_source_kind'], 'seller_disclosure')
            self.assertEqual(API.agent_document_package.prepared_document_codes(rows[-1]),
                             ['TREC-55-1'] + (['TREC-61-0'] if water else []))
            for call in get.await_args_list:
                self.assertIn('agent_user_id=eq.' + USER['id'], call.args[0])
            self.assertIn('signature_offer_id', get.await_args_list[-1].args[0])

    def test_disclosure_only_package_is_supported(self):
        package, agreement, disclosure = fixtures()
        package['document_codes'] = ['TREC-55-1']
        (_, _, rows), _ = self.load(package, agreement, disclosure, agreement_ids=[])
        self.assertEqual(len(rows), 1)

    def test_unreviewed_wrong_owner_property_clients_brokerage_buyers_and_bound_sources_refused(self):
        for field, value in [
            ('agent_user_id', 'another-owner'), ('property_address', 'Different property'),
            ('seller_names', ['Different Seller']), ('brokerage_id', 'another-library'),
            ('buyer_names', ['Existing Buyer']), ('signature_offer_id', PACKAGE),
            ('seller_review_render_revision', 'old-render'),
        ]:
            package, agreement, disclosure = fixtures()
            disclosure[field] = value
            with self.subTest(field=field), self.assertRaises((ValueError, PermissionError)):
                self.load(package, agreement, disclosure)
        package, agreement, disclosure = fixtures()
        with self.assertRaises(PermissionError):
            self.load(package, agreement, disclosure, reviewed=False)

    def test_source_selection_rejects_duplicates_missing_water_and_unselected_documents(self):
        package, agreement, disclosure = fixtures(True)
        package['document_codes'].remove('TREC-61-0')
        with self.assertRaisesRegex(ValueError, 'selection'):
            self.load(package, agreement, disclosure)
        for values in (False, {}, [DRAFT_ID, DRAFT_ID], [DRAFT_ID, AGREEMENT]):
            with self.subTest(values=values), self.assertRaises(ValueError), \
                 patch.object(API, '_get', AsyncMock(return_value=[package])):
                asyncio.run(API._load_agent_document_package_agreements(USER, PACKAGE, [AGREEMENT], values))

    def test_composition_preserves_shared_disclosure_pdf_fields_recipients_and_reservation_reference(self):
        from lib.trec_seller_disclosure import build_signwell_fields
        for water in (False, True):
            package, agreement, disclosure = fixtures(water)
            (_, _, rows), _ = self.load(package, agreement, disclosure)
            fields = build_signwell_fields('TREC-55-1', {'seller_names': disclosure['seller_names'], 'buyer_names': []})[0]
            if water:
                fields += build_signwell_fields('TREC-61-0', {'seller_names': disclosure['seller_names'], 'buyer_names': []}, page_offset=4)[0]
            disclosure_pdf = pdf('QA disclosure', 6 if water else 4)
            reference = {'kind': 'seller_disclosure', 'id': DRAFT_ID, 'updated_at': disclosure['updated_at'],
                         'review_content_revision': disclosure['review_content_revision'], 'review_render_revision': RENDER_REVISION}
            plan = {'pdf_bytes': disclosure_pdf, 'fields': fields, 'content_fingerprint': 'd' * 64,
                    'source_reference': reference, 'recipients': [{'id': '1', 'name': disclosure['seller_names'][0],
                                                                  'email': 'qa@example.test'}]}
            notice_field = {'api_id': 'qa-notice-signature', 'recipient_id': '1', 'type': 'signature',
                            'page': 1, 'x': 100, 'y': 100, 'width': 100, 'height': 20, 'required': True}
            with patch.object(API, '_load_agent_document_package_agreements', AsyncMock(return_value=(PACKAGE, package, rows))), \
                 patch.object(API, '_standalone_signing_recipients', AsyncMock(return_value=plan['recipients'])), \
                 patch.object(API, '_render_owned_representation_agreement', AsyncMock(return_value=pdf('QA notice', 1))), \
                 patch.object(API, '_txr_signwell_fields', return_value=[[notice_field]]), \
                 patch.object(API, '_prepare_owned_seller_disclosure_package_document', AsyncMock(return_value=plan)) as prepare:
                _, _, sources, payload = asyncio.run(API._prepare_agent_document_package_signing(USER, PACKAGE, [AGREEMENT], [DRAFT_ID]))
            self.assertEqual(payload['fields'][1], fields)
            self.assertEqual(__import__('base64').b64decode(payload['files'][1]['file_base64']), disclosure_pdf)
            self.assertEqual(payload['recipients'], plan['recipients'])
            self.assertFalse(payload['apply_signing_order'])
            context = API._agent_document_package_signing_context(USER, PACKAGE, package, sources, payload)
            self.assertEqual(context['signing_sources'], [{'id': AGREEMENT, 'updated_at': agreement['updated_at']}])
            self.assertEqual(context['disclosure_signing_sources'], [{k: v for k, v in reference.items() if k != 'kind'}])
            self.assertEqual(payload['metadata']['document_codes'], package['document_codes'])
            prepare.assert_awaited_once_with(USER, DRAFT_ID, disclosure['seller_names'], ['qa@example.test'],
                                            package['client_info']['propertyAddress'])



    def test_listing_review_resolves_selected_disclosure_without_changing_listing_file(self):
        package, agreement, disclosure = fixtures()
        package['document_codes'] = ['TXR-1101', 'TREC-55-1']
        agreement['form_code'] = 'TXR-1101'
        agreement['agreement_data'] = {'property_address': disclosure['property_address']}
        (_, _, rows), _ = self.load(package, agreement, disclosure)
        field = {'api_id': 'qa-listing-signature', 'recipient_id': '1', 'type': 'signature',
                 'page': 1, 'x': 100, 'y': 100, 'width': 100, 'height': 20, 'required': True}
        listing_pdf = pdf('QA listing unchanged', 1)
        recipients = [{'id': '1', 'name': disclosure['seller_names'][0], 'email': 'qa@example.test'}]
        async def render(user, saved, **kwargs):
            kwargs['fingerprint_context'].update(listing_packet={
                'included': [{'code': 'TXR-1101', 'label': 'Listing agreement'}],
                'pending': [{'code': 'B', 'label': 'Seller disclosure'}, {'code': 'D', 'label': 'Survey'}]},
                listing_packet_fields=[[field]])
            return listing_pdf
        plan = {'pdf_bytes': pdf('QA disclosure', 4), 'fields': [{**field, 'api_id': 'qa-disclosure-signature'}],
                'recipients': recipients, 'content_fingerprint': 'd' * 64,
                'source_reference': {'kind': 'seller_disclosure', 'id': DRAFT_ID,
                                     'updated_at': disclosure['updated_at'],
                                     'review_content_revision': disclosure['review_content_revision'],
                                     'review_render_revision': RENDER_REVISION}}
        with patch.object(API, '_load_agent_document_package_agreements', AsyncMock(return_value=(PACKAGE, package, rows))), \
             patch.object(API, '_txr1101_stored_answers', return_value={'foreign_person': 'no'}), \
             patch.object(API, '_standalone_signing_recipients', AsyncMock(return_value=recipients)), \
             patch.object(API, '_render_owned_representation_agreement', side_effect=render), \
             patch.object(API, '_prepare_owned_seller_disclosure_package_document', AsyncMock(return_value=plan)):
            preview = asyncio.run(API._preview_agent_document_package_signing(USER, PACKAGE, [AGREEMENT], [DRAFT_ID]))
        self.assertEqual(preview['documents'][0]['listingPacket']['pending'], ['Survey'])
        self.assertIn('Seller disclosure (separate file in this package)',
                      preview['documents'][0]['listingPacket']['included'])
        self.assertEqual(len(preview['documents']), 2)

    def test_listing_property_is_checked_even_without_package_property(self):
        package, agreement, disclosure = fixtures()
        agreement['form_code'] = 'TXR-1101'
        agreement['agreement_data'] = {'property_address': disclosure['property_address']}
        package['document_codes'] = ['TXR-1101', 'TREC-55-1']
        package['client_info']['propertyAddress'] = ''
        self.load(package, agreement, disclosure)
        agreement['agreement_data']['property_address'] = 'Different listing property'
        with self.assertRaisesRegex(ValueError, 'same property'):
            self.load(package, agreement, disclosure)

    def test_disclosure_only_package_appends_iabs_once_without_new_signature_fields(self):
        import base64
        from io import BytesIO
        from pypdf import PdfReader
        from lib.trec_seller_disclosure import build_signwell_fields
        package, agreement, disclosure = fixtures()
        package['document_codes'] = ['TREC-55-1', 'IABS']
        package['client_info']['profileDocuments'] = {'IABS': {'id': 'qa-iabs', 'updatedAt': 'qa-version'}}
        (_, _, rows), _ = self.load(package, agreement, disclosure, agreement_ids=[])
        source = pdf('QA disclosure', 4)
        fields = build_signwell_fields('TREC-55-1', {'seller_names': disclosure['seller_names'], 'buyer_names': []})[0]
        plan = {'pdf_bytes': source, 'fields': fields, 'content_fingerprint': 'd' * 64,
                'source_reference': {'kind': 'seller_disclosure', 'id': DRAFT_ID,
                                     'updated_at': disclosure['updated_at'],
                                     'review_content_revision': disclosure['review_content_revision'],
                                     'review_render_revision': RENDER_REVISION},
                'recipients': [{'id': '1', 'name': disclosure['seller_names'][0], 'email': 'qa@example.test'}]}
        with patch.object(API, '_load_agent_document_package_agreements', AsyncMock(return_value=(PACKAGE, package, rows))), \
             patch.object(API, '_prepare_owned_seller_disclosure_package_document', AsyncMock(return_value=plan)), \
             patch.object(API, '_agent_iabs_profile_pdf', AsyncMock(return_value=(pdf('QA IABS', 1), {}))) as iabs:
            result = asyncio.run(API._prepare_agent_document_package_signing(USER, PACKAGE, [], [DRAFT_ID]))
        payload = result[-1]
        self.assertEqual(payload['fields'], [fields])
        self.assertEqual(len(payload['files']), 1)
        self.assertEqual(payload['metadata']['document_codes'], ['TREC-55-1', 'IABS'])
        combined = PdfReader(BytesIO(base64.b64decode(payload['files'][0]['file_base64'])))
        self.assertEqual(len(combined.pages), 5)
        original = PdfReader(BytesIO(source))
        for index in range(4):
            self.assertEqual(combined.pages[index].get_contents().get_data(), original.pages[index].get_contents().get_data())
        iabs.assert_awaited_once_with(USER, expected_id='qa-iabs', expected_updated_at='qa-version')

    def test_discovery_batches_proof_and_claims_without_returning_private_details(self):
        package, _, disclosure = fixtures(True)
        proof = {'draft_id': DRAFT_ID, 'agent_user_id': USER['id'], 'brokerage_id': disclosure['brokerage_id'],
                 'seller_index': 1, 'seller_name': disclosure['seller_names'][0], 'seller_attested_name': disclosure['seller_names'][0],
                 'seller_attested_at': '2026-12-06T00:00:00Z', 'review_content_revision': disclosure['review_content_revision'],
                 'review_render_revision': RENDER_REVISION}
        for claim, expected in [([], 'available'), ([{'disclosure_id': DRAFT_ID, 'package_id': PACKAGE}], 'this_package'),
                                ([{'disclosure_id': DRAFT_ID, 'package_id': None}], 'other_request')]:
            with patch.object(API, '_get', AsyncMock(side_effect=[[disclosure], [proof], claim])) as get:
                result = asyncio.run(API._list_agent_document_package_disclosures(USER, PACKAGE))
            self.assertEqual(get.await_count, 3)
            self.assertEqual(result[0]['signingAvailability'], expected)
            self.assertEqual(result[0]['documentCodes'], ['TREC-55-1', 'TREC-61-0'])
            self.assertNotIn('response_data', str(result))
            self.assertNotIn('seller_attested', str(result))
            self.assertNotIn(PACKAGE, str(result))
        with patch.object(API, '_get', AsyncMock(side_effect=[[disclosure], [], []])):
            self.assertEqual(asyncio.run(API._list_agent_document_package_disclosures(USER, PACKAGE)), [])

    def test_discovery_refuses_unavailable_or_unbounded_proof_and_reservation_reads(self):
        _, _, disclosure = fixtures()
        for links, claims in [(None, []), ([{}] * 1000, []), ([], None),
                              ([], [{'disclosure_id': DRAFT_ID, 'package_id': 'invalid'}])]:
            with self.subTest(links=type(links).__name__, claims=claims), \
                 patch.object(API, '_get', AsyncMock(side_effect=[[disclosure], links, claims])), \
                 self.assertRaises(RuntimeError):
                asyncio.run(API._list_agent_document_package_disclosures(USER, PACKAGE))

    def test_preview_rechecks_disclosure_reference_and_protects_confirmed_send_identity(self):
        from lib import signwell_delivery
        package, agreement, disclosure = fixtures()
        ref = {'id': DRAFT_ID, 'updated_at': disclosure['updated_at'],
               'review_content_revision': disclosure['review_content_revision'], 'review_render_revision': RENDER_REVISION}
        rows = [agreement, {**disclosure, 'form_code': 'TREC-55-1', 'client_names': disclosure['seller_names'],
                            '_hof_source_kind': 'seller_disclosure', '_hof_disclosure_source_reference': ref}]
        payload = {'metadata': {'form_codes': ['TXR-1506', 'TREC-55-1'], 'document_codes': package['document_codes']},
                   'files': [{'name': 'notice.pdf'}, {'name': 'disclosure.pdf'}], 'fields': [[{}], [{}]],
                   'recipients': [{'id': '1', 'name': disclosure['seller_names'][0], 'email': 'qa@example.test'}]}
        context = API._agent_document_package_signing_context(USER, PACKAGE, package, rows, payload)
        fingerprint = signwell_delivery.request_fingerprint(payload, context)
        with patch.object(API, '_prepare_agent_document_package_signing',
                          AsyncMock(return_value=(PACKAGE, package, rows, payload))) as prepare, \
             patch.object(API, 'TXR_SIGNING_ENABLED', True), patch.object(API, 'SIGNWELL_ENABLED', True), \
             patch.object(API, 'SIGNWELL_API_KEY', 'fictional'), \
             patch.object(API, '_deliver_tracked_signwell_request', AsyncMock(
                 return_value={'state': 'sent', 'document': {}, 'message': 'QA', 'recovered': False})) as deliver:
            asyncio.run(API._send_agent_document_package(USER, PACKAGE, [AGREEMENT], fingerprint, [DRAFT_ID]))
            self.assertEqual(deliver.await_args.args[-1]['disclosure_signing_sources'], [ref])
            prepare.assert_awaited_once_with(USER, PACKAGE, [AGREEMENT], disclosure_ids=[DRAFT_ID])
            ref['review_content_revision'] = PACKAGE
            with self.assertRaisesRegex(PermissionError, 'changed after review'):
                asyncio.run(API._send_agent_document_package(USER, PACKAGE, [AGREEMENT], fingerprint, [DRAFT_ID]))
            self.assertEqual(deliver.await_count, 1)

    def test_additive_http_selection_preserves_authentication_and_rejects_injected_payloads(self):
        from tests.test_custom_package_preparation import CustomPackagePreparationTests, API as ROUTE
        request = lambda body, user=USER: CustomPackagePreparationTests.request(self, body, user)
        for action, function, key in [
            ('validate_agent_document_package_agreements', '_validate_agent_document_package_agreements', 'package'),
            ('preview_agent_document_package_signing', '_preview_agent_document_package_signing', 'preview'),
            ('send_agent_document_package', '_send_agent_document_package', 'package'),
        ]:
            body = {'action': action, 'packageId': PACKAGE, 'agreementIds': [], 'disclosureIds': [DRAFT_ID]}
            if action.startswith('send_'):
                body['confirmedPackageFingerprint'] = 'a' * 64
            with self.subTest(action=action), patch.object(ROUTE, function, AsyncMock(return_value={})) as operation:
                self.assertEqual(request(body, None)[0], 401)
                self.assertEqual(request(body)[0], 200)
                self.assertEqual(operation.await_args.kwargs, {'disclosure_ids': [DRAFT_ID]})
                self.assertEqual(request({**body, 'fields': []})[0], 400)
                self.assertEqual(operation.await_count, 1)
        with patch.object(ROUTE, '_list_agent_document_package_prepared_drafts', AsyncMock(return_value=[])) as operation:
            self.assertEqual(request({'action': 'list_agent_document_package_prepared_drafts',
                                      'packageId': PACKAGE, 'includeDisclosures': True})[0], 200)
            self.assertEqual(operation.await_args.kwargs, {'include_disclosures': True})
            self.assertEqual(request({'action': 'list_agent_document_package_prepared_drafts',
                                      'includeDisclosures': 'true'})[0], 400)


if __name__ == '__main__':
    unittest.main()
