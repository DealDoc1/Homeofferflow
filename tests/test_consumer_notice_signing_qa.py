import base64
import copy
import hashlib
import json
import os
from pathlib import Path
from types import SimpleNamespace
import unittest
from unittest.mock import AsyncMock, patch

from lib import consumer_notice_signing_qa as qa
from tests.test_operator_amendment_signing_qa import MODULE, USER, SCENARIO, DOC


class ConsumerNoticeRecipeTests(unittest.TestCase):
    def test_unreviewed_source_and_revision_cannot_generate_a_send(self):
        with patch.object(qa, 'render_txr_1506') as render:
            with self.assertRaisesRegex(ValueError, 'reviewed TXR-1506 source'):
                qa.build_packet(b'not the approved source')
            render.assert_not_called()
        with self.assertRaisesRegex(ValueError, 'exact reviewed'):
            qa.build_payload(b'%PDF synthetic', [[]], '0' * 40)
        with self.assertRaisesRegex(ValueError, 'reviewed map'):
            qa.build_payload(b'%PDF synthetic', [[]], qa.REVIEWED_SOURCE_COMMIT)

    def test_recipe_has_only_uncovered_cases_and_no_delivery_dependency(self):
        self.assertEqual([(c['role'], c['client_count'], c['continuation_required'])
                          for c in qa.cases()], [('broker', 1, False), ('broker', 2, True),
                                                 ('associate', 2, True)])
        source = Path('lib/consumer_notice_signing_qa.py').read_text()
        for text in ['httpx', 'getpass', 'from tests', 'from scripts', 'os.environ']:
            self.assertNotIn(text, source)


class ActualConsumerNoticeRecipeTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        directory = os.environ.get('HOF_BUYER_QA_SOURCE_DIR')
        if not directory:
            raise unittest.SkipTest('Opt-in approved private source is not configured.')
        cls.source = (Path(directory) / 'TXR1506.pdf').read_bytes()
        cls.packet, cls.fields, cls.coverage = qa.build_packet(cls.source)

    def test_provider_remapping_preserves_every_reviewed_page_and_field_property(self):
        original, fields, cases = qa.build_review_packet(self.source)
        self.assertEqual(len(self.fields[0]), 47)
        self.assertEqual(len(self.coverage), 3)
        self.assertEqual(self.coverage[-1]['output_pages'][-1], 20)
        for old, new in zip(fields[0], self.fields[0]):
            self.assertEqual({k:v for k,v in old.items() if k!='recipient_id'},
                             {k:v for k,v in new.items() if k!='recipient_id'})
            self.assertEqual(new['recipient_id'], 'qa_b' if old['recipient_id']=='2' else 'qa_a')
        for case in self.coverage:
            self.assertEqual(case['source_pages'], list(range(1,len(case['output_pages'])+1)))
        self.assertEqual(sum(f['recipient_id']=='qa_a' for f in self.fields[0]), 31)
        self.assertEqual(sum(f['recipient_id']=='qa_b' for f in self.fields[0]), 16)

    def test_fixed_payload_is_nonbinding_parallel_and_has_no_custom_completion_controls(self):
        before = copy.deepcopy(self.fields)
        payload = qa.build_payload(self.packet, self.fields, qa.REVIEWED_SOURCE_COMMIT)
        self.assertTrue(payload['test_mode'])
        for option in ['draft', 'apply_signing_order', 'with_signature_page', 'reminders']:
            self.assertIs(payload[option], False)
        self.assertEqual(payload['recipients'], list(qa.QA_RECIPIENTS))
        self.assertEqual(base64.b64decode(payload['files'][0]['file_base64']), self.packet)
        self.assertEqual(payload['metadata']['qa_revision'], qa.QA_REVISION)
        self.assertNotIn('checkbox_groups', payload)
        self.assertNotIn('conditional_rules', payload)
        self.assertEqual(self.fields, before)
        self.assertEqual(hashlib.sha256(json.dumps(self.fields,sort_keys=True).encode()).hexdigest(), qa.FIELDS_SHA256)
        changed = copy.deepcopy(self.fields); changed[0][0]['y'] += 1
        with self.assertRaisesRegex(ValueError, 'reviewed map'):
            qa.build_payload(self.packet, changed, qa.REVIEWED_SOURCE_COMMIT)

    def test_shared_recipe_retains_the_previously_reviewed_original_role_layout(self):
        from scripts.qa.txr1506_missing_cases import build_packet
        _, manifest = build_packet(self.source)
        self.assertEqual(manifest['layout_sha256'],
            '992f03f059bb556795f52da6d94ed955f4f7ebf7f1231db5a21bb4f88cf9f632')
        self.assertFalse(manifest['recipient_roles_remapped'])
        self.assertTrue(manifest['nothing_sent'])


def response(status, value=None, content=b''):
    return SimpleNamespace(status_code=status, content=content, json=lambda:value)


class ProtectedConsumerNoticeTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.source = {'source_revision':'06-15-26', 'source_sha256':qa.SOURCE_SHA256,
                       'storage_bucket':'PRIVATE_BUCKET', 'storage_path':'PRIVATE_PATH'}
        self.client = AsyncMock(); self.client.__aenter__.return_value=self.client
        for p in [patch.object(MODULE,'SIGNWELL_ENABLED',True),
                  patch.object(MODULE,'SIGNWELL_API_KEY','PRIVATE_KEY'),
                  patch.object(MODULE,'_is_platform_admin',AsyncMock(return_value=True)),
                  patch.object(MODULE,'_get',AsyncMock(side_effect=[SCENARIO,[],[self.source]])),
                  patch.object(MODULE,'_patch',AsyncMock()),
                  patch.object(MODULE.httpx,'AsyncClient',return_value=self.client),
                  patch.object(qa,'build_packet',return_value=(b'%PDF synthetic',[[]],[])),
                  patch.object(qa,'build_payload',return_value={
                      'name':qa.DOCUMENT_PREFIX+qa.REVIEWED_SOURCE_COMMIT[:12],'test_mode':True})]:
            p.start(); self.addCleanup(p.stop)

    async def test_one_reserved_test_uses_pinned_source_and_sanitized_receipt(self):
        self.client.get.return_value=response(200,content=b'%PDF source')
        self.client.post.side_effect=[response(201,[{'id':'new-run'}]),
            response(201,{'id':DOC,'test_mode':True,'status':'Sent','embedded_signing_url':'SECRET_LINK'})]
        result=await MODULE._consumer_notice_signing_qa(USER,send=True)
        self.assertEqual(result['phase'],'created')
        self.assertEqual(self.client.post.await_count,2)
        self.assertFalse(self.client.get.await_args.kwargs['follow_redirects'])
        self.assertEqual(self.client.post.await_args_list[0].kwargs['json']['release_name'],qa.QA_REVISION)
        for value in ['PRIVATE_KEY','PRIVATE_PATH','SECRET_LINK']:
            self.assertNotIn(value,str(result)); self.assertNotIn(value,str(MODULE._patch.call_args))

    async def test_owner_and_admin_are_required_before_source_access(self):
        with self.assertRaises(PermissionError):
            await MODULE._consumer_notice_signing_qa({**USER,'email':'other@example.test'},send=True)
        MODULE._get.assert_not_called()
        MODULE._is_platform_admin.return_value=False
        with self.assertRaises(PermissionError):
            await MODULE._consumer_notice_signing_qa(USER,send=True)
        self.client.get.assert_not_called(); self.client.post.assert_not_called()

    async def test_recorded_attempt_and_reservation_loser_never_send_again(self):
        recorded=[{'id':'winner','notes':json.dumps({'qa_revision':qa.QA_REVISION,'phase':'started'})}]
        MODULE._get.side_effect=[SCENARIO,recorded]
        await MODULE._consumer_notice_signing_qa(USER,send=True)
        self.client.get.assert_not_called(); self.client.post.assert_not_called()
        MODULE._get.side_effect=[SCENARIO,[],[self.source],recorded]
        self.client.get.return_value=response(200,content=b'%PDF source')
        self.client.post.return_value=response(409,{})
        result=await MODULE._consumer_notice_signing_qa(USER,send=True)
        self.assertEqual(result['run_id'],'winner'); self.assertEqual(self.client.post.await_count,1)
        MODULE._patch.assert_not_called()

    async def test_missing_changed_or_unreadable_source_never_reserves(self):
        for sources in [[],None,{},[None],[self.source,self.source],
                        [{**self.source,'source_revision':'old'}],
                        [{**self.source,'source_sha256':'wrong'}]]:
            MODULE._get.side_effect=[SCENARIO,[],sources]
            with self.assertRaises(ValueError): await MODULE._consumer_notice_signing_qa(USER,send=True)
        self.client.get.assert_not_called(); self.client.post.assert_not_called()
        for result in [response(302),response(503),response(200,content=b'not PDF')]:
            MODULE._get.side_effect=[SCENARIO,[],[self.source]]
            self.client.get.return_value=result
            with self.assertRaises(ValueError): await MODULE._consumer_notice_signing_qa(USER,send=True)
        self.client.post.assert_not_called(); qa.build_packet.assert_not_called()

    async def test_source_failure_is_sanitized_and_check_never_prepares_or_sends(self):
        self.client.get.side_effect=RuntimeError('PRIVATE_KEY PRIVATE_PATH')
        with self.assertRaises(ValueError) as caught:
            await MODULE._consumer_notice_signing_qa(USER,send=True)
        self.assertNotIn('PRIVATE',str(caught.exception))
        self.client.get.side_effect=None
        MODULE._get.side_effect=[SCENARIO,[]]
        result=await MODULE._consumer_notice_signing_qa(USER)
        self.assertEqual(result['phase'],'not_started')
        self.client.post.assert_not_called(); qa.build_packet.assert_not_called()

    def test_route_rejects_client_settings_after_platform_admin_check(self):
        source=Path('api/admin-dashboard.py').read_text()
        start=source.index('if data.get("action") in {"send_consumer_notice_signing_test", "check_consumer_notice_signing_test"}')
        self.assertLess(source.index('if not asyncio.run(_is_platform_admin(user)):',source.index('def do_POST')),start)
        self.assertIn('if set(data) != {"action"}',source[start:start+500])


if __name__ == '__main__': unittest.main()
