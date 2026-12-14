import contextlib
import io
from pathlib import Path
import subprocess
import tempfile
import unittest
from unittest.mock import patch
from scripts import verify_production_baseline as check

BASE='a'*40


class ProductionBaselineTests(unittest.TestCase):
    def fixture(self):
        return [{'alias':check.ALIAS,'projectId':check.PROJECT,'deploymentId':'dpl_QA123'},
                {'id':'dpl_QA123','projectId':check.PROJECT,'readyState':'READY','target':'production','meta':{'githubCommitSha':BASE}}]

    def live(self, rows):
        calls=[]
        def get(path, token):
            calls.append(path)
            return rows[len(calls)-1]
        result=check.verify_live(BASE,token='fixture-token',project_id=check.PROJECT,team_id=check.TEAM,get=get)
        return result,calls

    def test_local_check_rejects_moving_ref_and_candidate_itself_but_accepts_exact_previous_commit(self):
        with tempfile.TemporaryDirectory() as folder:
            root=Path(folder)
            def git(*args):
                return subprocess.check_output(['git',*args],cwd=root,text=True,stderr=subprocess.DEVNULL).strip()
            git('init');git('config','user.name','QA');git('config','user.email','qa@example.test')
            git('commit','--allow-empty','-m','baseline');base=git('rev-parse','HEAD')
            with self.assertRaises(ValueError):check.validate_base(base,root)
            git('commit','--allow-empty','-m','candidate')
            self.assertEqual(check.validate_base(base,root),base)
            for ref in ['HEAD','origin/main',base[:7],'$(touch bad)',BASE.upper()]:
                with self.assertRaises(ValueError):check.validate_base(ref,root)
            with self.assertRaises(subprocess.CalledProcessError):check.validate_base(BASE,root)

    def test_canonical_alias_ready_deployment_and_commit_match(self):
        result,calls=self.live(self.fixture())
        self.assertEqual(result,'dpl_QA123');self.assertEqual(len(calls),2)
        self.assertIn('/v4/aliases/www.homeofferflow.com?',calls[0])
        self.assertIn('teamId='+check.TEAM,calls[0]);self.assertIn('withGitRepoInfo=true',calls[1])

    def test_moved_alias_wrong_project_redirect_or_inactive_deployment_fails(self):
        cases=[(0,'alias','other.example.test'),(0,'projectId','prj_wrong'),(0,'redirect','https://other.example'),
               (0,'deploymentId','../../outside'),(0,'deletedAt',123),(1,'id','dpl_other'),
               (1,'projectId','prj_wrong'),(1,'target','preview'),(1,'readyState','BUILDING'),
               (1,'meta',{'githubCommitSha':'b'*40}),(1,'meta',{}),
               (1,'gitSource',{'sha':'b'*40})]
        for index,key,value in cases:
            with self.subTest(key=key,value=value):
                rows=self.fixture();rows[index][key]=value
                with self.assertRaises(ValueError):self.live(rows)

    def test_nested_project_response_and_git_source_work_without_meta(self):
        rows=self.fixture();rows[1].pop('projectId');rows[1].pop('meta')
        rows[1]['project']={'id':check.PROJECT};rows[1]['gitSource']={'sha':BASE}
        self.assertEqual(self.live(rows)[0],'dpl_QA123')
        rows[1]['projectId']='prj_conflicting'
        with self.assertRaises(ValueError):self.live(rows)

    def test_wrong_credentials_target_stops_before_api(self):
        for token,project,team in [('',check.PROJECT,check.TEAM),('qa','other',check.TEAM),('qa',check.PROJECT,'other')]:
            with patch.object(check,'api_get') as get:
                with self.assertRaises(ValueError):
                    check.verify_live(BASE,token=token,project_id=project,team_id=team,get=get)
                get.assert_not_called()

    def test_failure_output_never_echoes_provider_response_or_secret(self):
        with patch.object(check,'validate_base',return_value=BASE),patch.object(check,'verify_live',side_effect=RuntimeError('PRIVATE_TOKEN_AND_RESPONSE')):
            err=io.StringIO()
            with contextlib.redirect_stderr(err):self.assertEqual(check.main(['--base',BASE,'--verify-live']),1)
            self.assertNotIn('PRIVATE',err.getvalue())

    def test_api_does_not_follow_redirects(self):
        with self.assertRaises(ValueError):check.NoRedirect().redirect_request(None,None,302,'',{},'https://other.example')
