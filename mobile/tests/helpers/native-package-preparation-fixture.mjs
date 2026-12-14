import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {nativePackageRuntimeFixture} from './native-package-runtime-fixture.mjs';
import {owner, reference, details} from './package-create-recovery-fixture.mjs';
import {createPackagePreparation} from '../../src/packages/package-preparation.mjs';
import {packageDetailsHost} from './package-client-details-host.mjs';
import {createPackagePreparationScreen} from '../../src/packages/package-preparation-screen.mjs';
const root = fileURLToPath(new URL('../../../', import.meta.url));
const bridge = `import asyncio,json,sys
from lib import native_package_preparation as prep
from lib.agent_document_package import validate_package_completeness
b=json.loads(sys.stdin.read());p=b['package']; candidates=b['candidates']; data=b['body']
r={'id':p['id'],'agent_user_id':p['ownerUserId'],'client_request_id':p['requestId'],'transaction_type':p['transaction'],'document_codes':p['documents'],'client_info':p['clientInfo'],'version':p['version'],'status':p['status'],'created_at':p['createdAt'],'updated_at':p['updatedAt'],'signwell_document_id':'fictional' if p['deliveryTracked'] else None,'sent_at':p['updatedAt'] if p['sent'] else None,'signwell_delivery_journal':{} if p['deliveryReserved'] else None}
async def read(path):
 assert 'agent_user_id=eq.'+p['ownerUserId'] in path and 'id=eq.'+p['id'] in path
 return [r]
async def inventory(*args,**kwargs):return candidates
async def validate(user,identity,ids,disclosure_ids):
 selected=[next((c for c in candidates if c['id']==i and c['sourceKind']==kind),None) for kind,values in [('agreement',ids),('seller_disclosure',disclosure_ids)] for i in values]
 if any(c is None or c['signingAvailability']=='other_request' for c in selected):raise ValueError('Unavailable')
 validate_package_completeness(p['documents'],[code for c in selected for code in c['documentCodes']])
 if any(c['clientNames'] != [x['name'] for x in p['clientInfo']['parties']] for c in selected):raise ValueError('Wrong clients')
 return {'packageId':identity,'compatible':True,'sent':False,'combinedSigningAvailable':False}
try:
 result=asyncio.run(prep.describe({'id':p['ownerUserId']},data,read_rows=read,list_prepared=inventory) if data['action']=='get_native_document_package_preparation' else prep.validate({'id':p['ownerUserId']},data,read_rows=read,validate_prepared=validate))
 print(json.dumps({'status':200,'value':{'ok':True,**result}}))
except ValueError: print(json.dumps({'status':400,'value':{'error':'Review chosen forms'}}))
except PermissionError: print(json.dumps({'status':409,'value':{'error':'Changed'}}))
except RuntimeError: print(json.dumps({'status':503,'value':{'error':'Unavailable'}}))
`;
export const sourceId = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
export async function packagePreparationFixture() {
  const f = nativePackageRuntimeFixture(), original = f.apiOptions.fetchImpl;
  const saved = await f.session().save({...details(), documents: ['TXR-1507', 'TXR-1506']});
  const candidates = [{id: sourceId, sourceKind: 'agreement', formCode: 'TXR-1507', documentCodes: ['TXR-1507', 'TXR-1506'],
    clientNames: ['QA Buyer'], status: 'draft', updatedAt: '2026-12-09T20:00:00Z', signingAvailability: 'available'}];
  f.apiOptions.fetchImpl = async (url, init) => {
    const body = JSON.parse(init.body);
    if (!['get_native_document_package_preparation', 'validate_native_document_package_preparation'].includes(body.action)) return original(url, init);
    f.requests.push(body); if (f.flags.preparationFail) throw Error('PRIVATE');
    const result = JSON.parse(execFileSync(process.env.HOF_PYTHON || 'python3', ['-c', bridge], {cwd: root,
      input: JSON.stringify({body, package: f.rows.get(owner + ':' + reference), candidates}), encoding: 'utf8',
      env: {...process.env, PYTHONDONTWRITEBYTECODE: '1'}, timeout: 5000}));
    return Response.json(result.value, {status: result.status});
  };
  const session = f.session(), model = createPackagePreparation({userId: owner, package: saved.package, session});
  return {...f, session, model, candidates, saved: saved.package, row: () => f.rows.get(owner + ':' + reference),
    host: props => packageDetailsHost(model, props, createPackagePreparationScreen)};
}
