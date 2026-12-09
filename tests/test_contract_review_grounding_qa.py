from copy import deepcopy
import json
import unittest
from unittest.mock import AsyncMock, Mock, patch

from lib import contract_review_release_qa as qa
from tests.test_contract_review_release_qa import KEY, OWNER, pdf, reviewed, MODULE


class GroundingRunIsolationTests(unittest.IsolatedAsyncioTestCase):
    async def test_two_fixed_receipts_are_distinct_and_neither_can_substitute_for_the_other(self):
        for grounding in (False, True):
            run_id, revision = qa.identity(grounding)
            self.assertEqual(qa.key_configuration(KEY, grounding=grounding)['runId'], run_id)
            row = {'id': run_id, 'release_name': revision, 'executed_by': OWNER['id'],
                   'notes': json.dumps({'revision': revision, 'phase': 'review_ready'})}
            self.assertEqual(qa.inspect_receipt(row, OWNER['id'], grounding=grounding)['phase'], 'review_ready')
            with self.assertRaises(ValueError):
                qa.inspect_receipt(row, OWNER['id'], grounding=not grounding)
        self.assertNotEqual(qa.RUN_ID, qa.GROUNDING_RUN_ID)

    async def test_v2_generates_once_and_preserves_both_v1_and_v2_receipts_on_replay(self):
        v1 = {'id': qa.RUN_ID, 'release_name': qa.REVISION, 'executed_by': OWNER['id'],
              'notes': json.dumps({'revision': qa.REVISION, 'phase': 'review_ready'})}
        original = deepcopy(v1)
        row = None
        async def read(): return deepcopy(row)
        async def claim(receipt):
            nonlocal row
            if row is not None: return False
            row = {'id': qa.GROUNDING_RUN_ID, 'release_name': qa.GROUNDING_REVISION,
                   'executed_by': OWNER['id'], 'notes': json.dumps(receipt)}
            return True
        async def finish(receipt): row['notes'] = json.dumps(receipt)
        render = Mock(return_value=pdf()); count = AsyncMock(return_value=5000)
        generate = AsyncMock(return_value=reviewed())
        payload = {'expectedKeyFingerprint': qa.key_configuration(KEY)['keyFingerprint'], 'confirmFictionalPaidTest': True}
        kwargs = dict(read_run=read, render=render, count_tokens=count,
                      claim=claim, generate=generate, finish=finish, grounding=True)
        result = await qa.run_once(OWNER, KEY, payload, **kwargs)
        self.assertEqual(result['revision'], qa.GROUNDING_REVISION)
        self.assertEqual(await qa.run_once(OWNER, KEY, payload, **kwargs), result)
        generate.assert_awaited_once(); count.assert_awaited_once(); render.assert_called_once()
        self.assertEqual(v1, original)
        # A consumed v1 still returns before rendering/counting/generating.
        await qa.run_once(OWNER, KEY, payload, **{**kwargs, 'grounding': False,
            'read_run': AsyncMock(return_value=v1)})
        generate.assert_awaited_once(); count.assert_awaited_once(); render.assert_called_once()

    async def test_v2_configuration_reads_only_v2_without_transport_or_generation(self):
        with patch.object(MODULE, '_is_platform_admin', AsyncMock(return_value=True)), \
             patch.object(MODULE, '_get', AsyncMock(return_value=[])) as get, \
             patch.object(MODULE, '_render_contract_review_qa_packet') as render, \
             patch.object(MODULE.httpx, 'AsyncClient') as client:
            result = await MODULE._contract_review_release_qa(OWNER, {}, grounding=True)
        self.assertIn(qa.GROUNDING_RUN_ID, get.call_args.args[0])
        self.assertNotIn(qa.RUN_ID, get.call_args.args[0])
        self.assertEqual(result['configuration']['revision'], qa.GROUNDING_REVISION)
        self.assertEqual(result['receipt']['phase'], 'not_started')
        render.assert_not_called(); client.assert_not_called()


if __name__ == '__main__': unittest.main()
