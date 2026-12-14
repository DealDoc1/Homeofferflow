import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {loadDocumentPackageCatalog, validateDocumentPackageSelection} from '../../src/api/custom-document-packages.mjs';
import {createDocumentPackageLibrary} from '../../src/packages/document-package-library.mjs';
const root = fileURLToPath(new URL('../../../', import.meta.url));
const bridge = `import json,sys
from lib.custom_document_package import public_catalog,validate_selection,validate_draft
b=json.loads(sys.stdin.read())
try:
 if b['action']=='get_agent_document_package_catalog': result={'catalog':public_catalog()}
 elif b['action']=='validate_agent_document_package_draft': result={'draft':validate_draft(b['transaction'],b['documents'],b['clientInfo'])}
 else: result={'selection':validate_selection(b['documents'],b['transaction'])}
 print(json.dumps({'status':200,'value':{'ok':True,**result}}))
except ValueError as e: print(json.dumps({'status':400,'value':{'error':str(e)}}))
`;
export function packageServer(body) {return JSON.parse(execFileSync(process.env.HOF_PYTHON || 'python3', ['-c', bridge], {cwd: root, input: JSON.stringify(body), encoding: 'utf8', env: {...process.env, PYTHONDONTWRITEBYTECODE: '1'}, timeout: 5000}));}
export function packageLibraryFixture() {
  const owner = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', requests = [], flags = {current: true, failLoad: false, iabs: 'available', removed: []};
  const client = {auth: {getSession: async () => ({data: {session: {access_token: 'fictional', user: {id: owner}}}})}};
  const options = {isCurrent: () => flags.current, fetchImpl: async (_, init) => {
    const body = JSON.parse(init.body); requests.push(body);
    if (body.action === 'get_agent_document_package_catalog' && flags.failLoad) throw Error('PRIVATE');
    const result = packageServer(body);
    if (result.value.catalog) {result.value.catalog.documents = result.value.catalog.documents.filter(row => !flags.removed.includes(row.code)); result.value.catalog.profileDocuments = {IABS: {status: flags.iabs}};}
    return Response.json(result.value, {status: result.status});
  }};
  const model = createDocumentPackageLibrary({loadCatalog: () => loadDocumentPackageCatalog(client, owner, options),
    validateSelection: input => validateDocumentPackageSelection(client, owner, input, options), isCurrent: () => flags.current});
  return {model, flags, requests};
}
