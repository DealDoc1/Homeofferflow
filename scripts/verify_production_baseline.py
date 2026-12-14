#!/usr/bin/env python3
"""Verify an immutable release baseline; optionally confirm the canonical live alias.

Read-only. Never fetches Git objects, deploys, or prints API responses/secrets.
"""
import argparse
import json
import os
from pathlib import Path
import re
import subprocess
import sys
from urllib.parse import urlencode, quote
from urllib.request import Request, HTTPRedirectHandler, build_opener

ROOT = Path(__file__).resolve().parents[1]
ALIAS = 'www.homeofferflow.com'
PROJECT = 'prj_LupoeEEcWigvtw6CII2bL46l0RB3'
TEAM = 'team_BZUBDsoLMwlnaXtIES35YT4S'


class BaselineError(ValueError):
    """Only fixed, safe diagnostic messages may use this exception."""


def validate_base(base, root=ROOT):
    if not isinstance(base, str) or not re.fullmatch(r'[0-9a-f]{40}', base):
        raise BaselineError('Use the full lowercase 40-character deployed commit SHA, not a moving branch reference.')
    resolved = subprocess.check_output(['git', 'rev-parse', '--verify', base+'^{commit}'], cwd=root, text=True, stderr=subprocess.DEVNULL).strip()
    head = subprocess.check_output(['git', 'rev-parse', 'HEAD'], cwd=root, text=True).strip()
    if resolved != base or head == base:
        raise BaselineError('The baseline must be an available commit different from the release candidate.')
    return base


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        raise BaselineError('Vercel baseline lookup unexpectedly redirected.')


def api_get(path, token):
    request = Request('https://api.vercel.com'+path,
                      headers={'Authorization':'Bearer '+token, 'Accept':'application/json'})
    with build_opener(NoRedirect).open(request, timeout=30) as response:
        raw = response.read(2_000_001)
    if len(raw) > 2_000_000:
        raise BaselineError('Vercel baseline response exceeded its bounded size.')
    result = json.loads(raw)
    if not isinstance(result, dict):
        raise BaselineError('Vercel baseline response is invalid.')
    return result


def verify_live(base, *, token, project_id, team_id, get=api_get):
    if not token or project_id != PROJECT or team_id != TEAM:
        raise BaselineError('Existing HomeOfferFlow production credentials/target are required.')
    alias = get('/v4/aliases/'+ALIAS+'?'+urlencode({'teamId':TEAM,'projectId':PROJECT}), token)
    deployment_id = alias.get('deploymentId')
    if (alias.get('alias') != ALIAS or alias.get('projectId') != PROJECT
            or alias.get('redirect') or alias.get('deletedAt')
            or not isinstance(deployment_id, str) or not re.fullmatch(r'dpl_[A-Za-z0-9]+', deployment_id)):
        raise BaselineError('Canonical production alias did not identify the expected active project deployment.')
    deployment = get('/v13/deployments/'+quote(deployment_id, safe='')+'?'+urlencode({'teamId':TEAM,'withGitRepoInfo':'true'}), token)
    project = deployment.get('project') or {}
    project_ids = [value for value in (deployment.get('projectId'), project.get('id')) if value]
    if (deployment.get('id') != deployment_id or not project_ids or any(value != PROJECT for value in project_ids)
            or deployment.get('readyState') != 'READY' or deployment.get('target') != 'production'):
        raise BaselineError('Canonical deployment is not READY production for the expected project.')
    meta = deployment.get('meta') or {}
    source = deployment.get('gitSource') or {}
    shas = [sha for sha in (meta.get('githubCommitSha'), source.get('sha')) if sha]
    if not shas or any(sha != base for sha in shas):
        raise BaselineError('Live production differs from the reviewed baseline; recompare and reverify before release.')
    return deployment_id


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--base', required=True)
    parser.add_argument('--verify-live', action='store_true')
    args = parser.parse_args(argv)
    try:
        validate_base(args.base)
        if args.verify_live:
            verify_live(args.base, token=os.environ.get('VERCEL_TOKEN',''),
                        project_id=os.environ.get('VERCEL_PROJECT_ID',''), team_id=os.environ.get('VERCEL_ORG_ID',''))
    except BaselineError as exc:
        print('Production baseline verification failed: '+str(exc), file=sys.stderr)
        return 1
    except Exception:
        # Provider errors may contain sensitive response details. Keep CI output fixed.
        print('Production baseline verification failed. Require an available immutable deployed SHA different from HEAD; live mode also requires the canonical READY production match.', file=sys.stderr)
        return 1
    print('Canonical live production baseline verified.' if args.verify_live else 'Immutable local baseline verified; live identity is checked separately before deployment.')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
