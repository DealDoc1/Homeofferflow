import tempfile
from pathlib import Path
import unittest
from scripts.audit_production_snapshot import audit, safe_path


class ProductionSnapshotAuditTests(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory();self.addCleanup(self.temp.cleanup)
        self.root=Path(self.temp.name);self.production=self.root/'production';self.candidate=self.root/'candidate'
        for path in (self.production,self.candidate):path.mkdir()
        self.put(self.production,'api/live.py','production');self.put(self.candidate,'api/live.py','production')

    def put(self,root,name,content):
        path=root/name;path.parent.mkdir(parents=True,exist_ok=True);path.write_text(content)

    def test_identical_source_and_explicit_additive_scope_pass_with_content_fingerprints(self):
        self.put(self.candidate,'api/live.py','native extension');self.put(self.candidate,'lib/native.py','new adapter')
        result=audit(self.production,self.candidate,['api/live.py','lib/native.py'],['lib/native.py'])
        self.assertTrue(result['ok']);self.assertEqual(len(result['changes']),2)
        self.assertTrue(all(len(row['candidate_sha256'])==64 for row in result['changes']))

    def test_old_runtime_rollback_or_unexpected_new_endpoint_fails(self):
        self.put(self.candidate,'api/live.py','old code');self.put(self.candidate,'api/unplanned.py','unexpected')
        result=audit(self.production,self.candidate,[],['api/unplanned.py'])
        self.assertFalse(result['ok']);self.assertEqual({row['path'] for row in result['issues']},{'api/live.py','api/unplanned.py'})

    def test_deleted_live_assets_fail_even_when_listed_as_allowed_changes(self):
        self.put(self.production,'assets/listing.js','live workflow')
        result=audit(self.production,self.candidate,['assets/listing.js'])
        self.assertFalse(result['ok']);self.assertEqual(result['issues'][0]['reason'],'deleted_runtime')

    def test_source_ignore_rules_and_native_test_docs_do_not_create_web_runtime_noise(self):
        self.put(self.production,'.vercelignore','output/\nmobile/\n')
        self.put(self.candidate,'.vercelignore','output/\nmobile/\n')
        for name in ['output/private.pdf','mobile/App.jsx','tests/qa.py','docs/evidence.md']:
            self.put(self.production,name,'original');self.put(self.candidate,name,'changed')
        self.assertTrue(audit(self.production,self.candidate,[])['ok'])

    def test_symlinks_and_traversal_are_rejected_without_reading_external_content(self):
        (self.candidate/'api/live.py').unlink();(self.candidate/'api/live.py').symlink_to(self.root/'outside')
        self.assertEqual(audit(self.production,self.candidate,['api/live.py'])['issues'][0]['reason'],'runtime_symlink')
        for value in ['../outside','/private/file','dir\\file','']:
            with self.assertRaises(ValueError):safe_path(value)
