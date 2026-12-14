#!/usr/bin/env python3
"""Read-only exact production/candidate comparison; not deployment approval."""
import argparse
import fnmatch
import hashlib
import json
from pathlib import Path, PurePosixPath
import subprocess

EXCLUDED_PREFIXES=('mobile/','docs/','tests/','scripts/','supabase/','.github/','.git/','tmp/','output/')
EXCLUDED_FILES={'.gitignore','.easignore','README.md','requirements-test.txt','FOUNDING_PARTNER_PILOT_DEPLOY.md','PARTNER_RATE_CARD.md'}


def safe_path(value):
    if not isinstance(value,str) or not value or PurePosixPath(value).is_absolute() or '..' in PurePosixPath(value).parts or '\\' in value:
        raise ValueError('Scope entries must be relative repository paths.')
    return value


def runtime_path(name, ignored):
    if name.startswith(EXCLUDED_PREFIXES) or name in EXCLUDED_FILES:return False
    for pattern in ignored:
        pattern=pattern.strip().lstrip('/')
        if not pattern or pattern.startswith('#'):continue
        if pattern.endswith('/') and (name.startswith(pattern) or '/'+pattern in '/'+name):return False
        if fnmatch.fnmatch(name,pattern):return False
    return True


def audit(production,candidate,allowed,extra_candidates=()):
    allowed={safe_path(name) for name in allowed}
    ignored=(production/'.vercelignore').read_text().splitlines() if (production/'.vercelignore').exists() else []
    source={str(path.relative_to(production)) for path in production.rglob('*') if path.is_file() or path.is_symlink()}
    candidates=source|{safe_path(name) for name in extra_candidates}
    changes=[];issues=[];compared=0
    for name in sorted(candidates):
        if not runtime_path(name,ignored):continue
        old,new=production/name,candidate/name
        if old.is_symlink() or new.is_symlink():issues.append({'path':name,'reason':'runtime_symlink'});continue
        before=old.read_bytes() if old.is_file() else None;after=new.read_bytes() if new.is_file() else None
        compared+=1
        if before==after:continue
        kind='added' if before is None else 'deleted' if after is None else 'modified'
        changes.append({'path':name,'kind':kind,'production_sha256':hashlib.sha256(before).hexdigest() if before is not None else None,'candidate_sha256':hashlib.sha256(after).hexdigest() if after is not None else None})
        # No deletion is authorized by an ordinary changed-path allowance.
        if kind=='deleted' or name not in allowed:issues.append({'path':name,'reason':'deleted_runtime' if kind=='deleted' else 'outside_release_scope'})
    return {'ok':not issues,'compared_runtime_files':compared,'changes':changes,'issues':issues}


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--production-root',type=Path,required=True)
    parser.add_argument('--candidate-root',type=Path,default=Path.cwd())
    parser.add_argument('--scope-file',type=Path,required=True)
    parser.add_argument('--out',type=Path)
    args=parser.parse_args()
    scope=json.loads(args.scope_file.read_text());revision=scope.get('production_commit','')
    if len(revision)!=40 or any(char not in '0123456789abcdef' for char in revision):raise ValueError('Exact production commit is required.')
    if not args.production_root.is_dir() or not (args.production_root/'vercel.json').is_file():raise ValueError('Complete production source snapshot is required.')
    files=subprocess.check_output(['git','ls-files','--cached','--others','--exclude-standard','-z'],cwd=args.candidate_root).decode().split('\0')
    result=audit(args.production_root,args.candidate_root,scope['allowed_runtime_changes'],[name for name in files if name])
    result['production_commit']=revision
    result['candidate_head']=subprocess.check_output(['git','rev-parse','HEAD'],cwd=args.candidate_root,text=True).strip()
    if args.out:args.out.write_text(json.dumps(result,indent=2)+'\n')
    print(json.dumps({'ok':result['ok'],'production_commit':revision,'compared_runtime_files':result['compared_runtime_files'],'changed_runtime_files':len(result['changes']),'issues':result['issues']},indent=2))
    return 0 if result['ok'] else 1


if __name__=='__main__':raise SystemExit(main())
