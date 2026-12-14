from copy import deepcopy
import json
import re
import subprocess
from pathlib import Path
import unittest
import uuid
import httpx
from lib import native_disclosure_history as history
from tests import test_native_disclosure_drafts as base
OWNER, WATER = base.OWNER, base.WATER


class NativeDisclosureHistoryTests(unittest.TestCase):
    setUp = base.NativeDisclosureDraftTests.setUp
    call = base.NativeDisclosureDraftTests.call
    def list(self, cursor=None, **changes):
        return self.call({'action': 'list_native_disclosure_drafts', 'nativeDisclosureHistoryVersion': 1, 'cursor': cursor, **changes})
    def seed(self, count=60):
        self.history_rows = [{'id': str(uuid.UUID(int=i+1)), 'agent_user_id': OWNER, 'property_address': f'{i+1} Fictional QA Road',
            'seller_names': ['José QA 李'], 'status': ['draft', 'sent', 'signed', 'void'][i % 4],
            'created_at': '2026-12-09T20:00:00.123456+00:00', 'updated_at': '2026-12-09T20:00:00Z',
            'response_data': {'PRIVATE': 'private answers'}, 'signwell_document_id': 'PRIVATE'} for i in range(count)]
        original = self.store.handle
        def handle(req):
            if req.method == 'GET' and 'order' in req.url.params:
                self.store.calls.append((req.method, str(req.url)))
                params = dict(req.url.params); self.assertEqual(params['select'], history.SELECT)
                rows = [row for row in self.history_rows if row['agent_user_id'] == params['agent_user_id'][3:]]
                rows.sort(key=lambda row: (history.stamp(row['created_at']), row['id']), reverse=True)
                if 'or' in params:
                    match = re.fullmatch(r'\(created_at.lt.(.+),and\(created_at.eq.(.+),id.lt.([^,)]+)\)\)', params['or'])
                    self.assertIsNotNone(match, params['or']); self.assertEqual(match[1], match[2])
                    rows = [row for row in rows if (history.stamp(row['created_at']), row['id']) < (history.stamp(match[1]), match[3])]
                return httpx.Response(200, json=[{key: row[key] for key in history.SELECT.split(',')} for row in rows[:26]])
            return original(req)
        self.store.handle = handle
    def test_history_pages_tied_timestamps_without_duplicate_or_answer_fields(self):
        self.seed(); pages=[]; token=None
        while True:
            code, page = self.list(token); self.assertEqual(code, 200, page); pages.append(page); token=page['nextCursor']
            if token is None: break
        items = [item for page in pages for item in page['items']]
        self.assertEqual([len(page['items']) for page in pages], [25,25,10]); self.assertEqual(len({item['id'] for item in items}),60)
        self.assertNotIn('PRIVATE',json.dumps(pages)); self.assertEqual(self.store.posts,0)
        run=subprocess.run(['node','tests/native_disclosure_history_contract.runtime.mjs'],cwd=Path(__file__).resolve().parents[1],text=True,input=json.dumps({'owner':OWNER,'pages':pages}),capture_output=True)
        self.assertEqual(run.returncode,0,run.stderr)
    def test_history_cursor_stays_valid_when_boundary_deleted_or_other_rows_updated_and_new_row_inserted(self):
        self.seed(); _, page = self.list(); first_ids={item['id'] for item in page['items']}
        boundary=page['items'][-1]['id']; self.history_rows=[row for row in self.history_rows if row['id']!=boundary]
        for row in self.history_rows: row['updated_at']='2026-12-10T00:00:00Z'
        new=deepcopy(self.history_rows[0]);new.update(id=str(uuid.uuid4()),created_at='2026-12-10T00:00:00Z');self.history_rows.append(new)
        code, later=self.list(page['nextCursor']);self.assertEqual(code,200,later);self.assertFalse(first_ids & {item['id'] for item in later['items']})
        self.assertNotIn(new['id'],[item['id'] for item in later['items']]);self.assertEqual(self.list()[1]['items'][0]['id'],new['id'])
    def test_history_rejects_foreign_and_malformed_cursors_before_storage(self):
        self.seed(); _, page=self.list(); foreign=history.cursor(WATER,page['items'][-1]);before=len(self.store.calls)
        for token in [foreign,'bad!',5,'a'*513]: self.assertEqual(self.list(token)[0],400)
        for change in [{'nativeDisclosureHistoryVersion':True},{'userId':OWNER},{'limit':999}]:self.assertEqual(self.list(**change)[0],400)
        self.assertEqual(len(self.store.calls),before)
    def test_history_rejects_malformed_foreign_and_out_of_order_storage_responses(self):
        self.seed(2); original=self.store.handle
        for change in ['foreign','order','duplicate','badstamp']:
            def handle(req):
                response=original(req);rows=response.json()
                if change=='foreign':rows[0]['agent_user_id']=WATER
                elif change=='order':rows.reverse()
                elif change=='duplicate':rows[1]=rows[0]
                else:rows[0]['created_at']='PRIVATE invalid timestamp'
                return httpx.Response(200,json=rows)
            self.store.handle=handle;code,result=self.list();self.assertEqual(code,503,result);self.assertNotIn('PRIVATE',json.dumps(result))
            self.store.handle=original
    def test_history_owner_filter_never_lists_another_agent_and_handles_empty(self):
        self.seed(1);self.history_rows[0]['agent_user_id']=WATER
        self.assertEqual(self.list(),(200,{'nativeDisclosureHistoryVersion':1,'items':[],'nextCursor':None}))
