"""Reviewed seller disclosure components, without provider calls or invented buyers."""
import asyncio
from copy import deepcopy
import unittest
from unittest.mock import AsyncMock, patch

from lib import seller_disclosure_package as rules
from lib.seller_disclosure_explanations import RENDER_REVISION, continuation_fields
from lib.trec_seller_disclosure import build_signwell_fields
from tests.test_custom_document_package_drafts import API
from tests.test_seller_disclosure_signing_boundary import draft_record, USER, DRAFT_ID
from tests.test_representation_package import pdf


class DisclosurePackagePreparationTests(unittest.TestCase):
    def draft(self, sellers=1, water=False):
        row = draft_record(sellers=sellers, water=water)
        row.update(status='draft', updated_at='2026-12-05T00:00:00Z')
        row['seller_names'] = ['QA José 李 ' + 'Long Name ' * 3, 'QA Zoë Seller'][:sellers]
        return row

    def prepare(self, row, **changes):
        names = changes.get('client_names', list(row['seller_names']))
        emails = changes.get('client_emails', [f'qa-seller-{i}@example.test' for i in range(len(names))])
        rendered = pdf('QA disclosure composition', 7 if row.get('water_source_id') else 5)
        async def render(_user, _id, **kwargs):
            self.assertEqual(kwargs['expected_review_revision'], row['review_content_revision'])
            kwargs['fingerprint_context'].update(source_sha256='a' * 64)
            kwargs['layout_context']['continuation_pages'] = [7 if row.get('water_source_id') else 5]
            return rendered
        with patch.object(API, '_get', AsyncMock(return_value=[row])) as get, \
             patch.object(API, '_seller_reviews_complete_for_draft', AsyncMock(return_value=changes.get('reviewed', True))) as review, \
             patch.object(API, '_render_seller_disclosure_draft_preview', side_effect=render) as renderer, \
             patch.object(API, '_deliver_tracked_signwell_request', AsyncMock()) as delivery:
            result = asyncio.run(API._prepare_owned_seller_disclosure_package_document(
                USER, DRAFT_ID, names, emails, changes.get('property_address')))
        delivery.assert_not_awaited()
        return result, rendered, get, review, renderer

    def test_same_sellers_only_plan_keeps_water_and_continuation_maps_and_exact_pdf(self):
        for sellers in (1, 2):
            for water in (False, True):
                with self.subTest(sellers=sellers, water=water):
                    row = self.draft(sellers, water)
                    plan, rendered, get, review, renderer = self.prepare(row)
                    self.assertEqual(plan['pdf_bytes'], rendered)
                    self.assertEqual(plan['document_codes'], ['TREC-55-1'] + (['TREC-61-0'] if water else []))
                    signing = {'seller_names': row['seller_names'], 'buyer_names': []}
                    fields = build_signwell_fields('TREC-55-1', signing)[0]
                    if water: fields += build_signwell_fields('TREC-61-0', signing, page_offset=4)[0]
                    fields += continuation_fields(signing, [7 if water else 5])
                    self.assertEqual(plan['fields'], fields)
                    self.assertFalse(any('buyer' in item['api_id'] for item in plan['fields']))
                    self.assertEqual([person['id'] for person in plan['recipients']], [str(i + 1) for i in range(sellers)])
                    self.assertEqual(plan['source_reference']['kind'], 'seller_disclosure')
                    self.assertEqual(plan['source_reference']['review_content_revision'], row['review_content_revision'])
                    self.assertEqual(plan['source_reference']['review_render_revision'], row['seller_review_render_revision'])
                    self.assertEqual(len(plan['content_fingerprint']), 64)
                    self.assertIn('agent_user_id=eq.' + USER['id'], get.await_args.args[0])
                    self.assertIn('seller_review_attested=is.true', get.await_args.args[0])
                    review.assert_awaited_once()
                    renderer.assert_awaited_once()

    def test_wrong_property_sellers_buyers_or_known_delivery_are_refused_before_render(self):
        variants = []
        row = self.draft(); row['buyer_names'] = ['Named Buyer']; variants.append((row, {}))
        row = self.draft(); row['signwell_document_id'] = 'existing-private-request'; variants.append((row, {}))
        row = self.draft(); row['response_data']['_hof_signature_delivery'] = {}; variants.append((row, {}))
        variants.extend([(self.draft(), {'client_names': ['Different Seller']}),
                         (self.draft(), {'property_address': 'Different property'}),
                         (self.draft(2), {'client_names': list(reversed(self.draft(2)['seller_names']))})])
        for row, options in variants:
            with self.subTest(options=options), \
                 patch.object(API, '_get', AsyncMock(return_value=[row])), \
                 patch.object(API, '_render_seller_disclosure_draft_preview', AsyncMock()) as render, \
                 self.assertRaises((PermissionError, ValueError)):
                asyncio.run(API._prepare_owned_seller_disclosure_package_document(
                    USER, DRAFT_ID, options.get('client_names', row['seller_names']),
                    ['qa@example.test'] * len(row['seller_names']), options.get('property_address')))
            render.assert_not_awaited()

    def test_cached_attestation_cannot_replace_current_per_seller_review(self):
        row = self.draft()
        for reviewed, revision in [(False, RENDER_REVISION), (True, 'old-layout')]:
            changed = deepcopy(row); changed['seller_review_render_revision'] = revision
            with patch.object(API, '_get', AsyncMock(return_value=[changed])), \
                 patch.object(API, '_seller_reviews_complete_for_draft', AsyncMock(return_value=reviewed)), \
                 patch.object(API, '_render_seller_disclosure_draft_preview', AsyncMock()) as render, \
                 self.assertRaisesRegex(PermissionError, 'Every seller'):
                asyncio.run(API._prepare_owned_seller_disclosure_package_document(
                    USER, DRAFT_ID, changed['seller_names'], ['qa@example.test']))
            render.assert_not_awaited()

    def test_owner_response_and_source_render_race_are_rechecked(self):
        row = self.draft(); row['agent_user_id'] = 'another-owner'
        with patch.object(API, '_get', AsyncMock(return_value=[row])), \
             patch.object(API, '_render_seller_disclosure_draft_preview', AsyncMock()) as render, \
             self.assertRaises(PermissionError):
            asyncio.run(API._prepare_owned_seller_disclosure_package_document(
                USER, DRAFT_ID, row['seller_names'], ['qa@example.test']))
        render.assert_not_awaited()
        row = self.draft()
        with patch.object(API, '_get', AsyncMock(return_value=[row])), \
             patch.object(API, '_seller_reviews_complete_for_draft', AsyncMock(return_value=True)), \
             patch.object(API, '_render_seller_disclosure_draft_preview', AsyncMock(
                 side_effect=PermissionError('This disclosure changed. Review the updated answers before continuing.'))), \
             self.assertRaisesRegex(PermissionError, 'disclosure changed'):
            asyncio.run(API._prepare_owned_seller_disclosure_package_document(
                USER, DRAFT_ID, row['seller_names'], ['qa@example.test']))

    def test_malformed_saved_records_and_answers_cannot_become_package_components(self):
        for records in ({}, [None], [self.draft(), self.draft()]):
            with patch.object(API, '_get', AsyncMock(return_value=records)), self.assertRaises(PermissionError):
                asyncio.run(API._prepare_owned_seller_disclosure_package_document(
                    USER, DRAFT_ID, ['QA Seller'], ['qa@example.test']))
        for key in ('response_data', 'water_rights_data'):
            row = self.draft(); row[key] = []
            with self.subTest(key=key), patch.object(API, '_get', AsyncMock(return_value=[row])), self.assertRaises(ValueError):
                asyncio.run(API._prepare_owned_seller_disclosure_package_document(
                    USER, DRAFT_ID, row['seller_names'], ['qa@example.test']))

    def test_content_identity_binds_answers_review_sources_and_maps_but_ignores_journal(self):
        row = self.draft()
        fields = [{'api_id': 'signature', 'recipient_id': '1'}]
        original = rules.content_fingerprint(row, {'source_sha256': 'a' * 64}, fields)
        for key, value in [('review_content_revision', 'new-review'), ('water_source_id', 'added-water'),
                           ('disclosure_source_revision', 'new-source'), ('property_address', 'other property'),
                           ('response_data', {'known_defects_explanation': 'New seller answer'})]:
            changed = deepcopy(row); changed[key] = value
            self.assertNotEqual(original, rules.content_fingerprint(changed, {'source_sha256': 'a' * 64}, fields))
        changed = deepcopy(row); changed['response_data']['_hof_signature_delivery'] = {'phase': 'draft'}
        self.assertEqual(original, rules.content_fingerprint(changed, {'source_sha256': 'a' * 64}, fields))
        self.assertNotEqual(original, rules.content_fingerprint(row, {'source_sha256': 'b' * 64}, fields))
        self.assertNotEqual(original, rules.content_fingerprint(row, {'source_sha256': 'a' * 64}, [{**fields[0], 'page': 2}]))


if __name__ == '__main__':
    unittest.main()
