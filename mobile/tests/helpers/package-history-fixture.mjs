import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {createNativePackageRuntime} from '../../src/packages/native-package-runtime.mjs';
const bridge = `import asyncio,json
from tests.test_native_package_history import bundle
print(json.dumps(asyncio.run(bundle())))`;
export const packageHistoryData = JSON.parse(execFileSync(process.env.HOF_PYTHON || 'python3', ['-c', bridge], {
  cwd: fileURLToPath(new URL('../../../', import.meta.url)), encoding: 'utf8', env: {...process.env, PYTHONDONTWRITEBYTECODE: '1'}, timeout: 5000}));
export const historyOwner = packageHistoryData.pages[0].ownerUserId;
export function packageHistoryFixture() {
  const data = structuredClone(packageHistoryData), requests = [], storageCalls = [], flags = {current: true, owner: historyOwner, fail: false};
  const client = {auth: {getSession: async () => ({data: {session: {access_token: 'fictional', user: {id: flags.owner}}}})}};
  const apiOptions = {fetchImpl: async (url, init) => {
    if (String(url) !== 'https://www.homeofferflow.com/api/admin-dashboard') throw Error('Unexpected origin');
    const body = JSON.parse(init.body); requests.push(body); await flags.onRequest?.(body);
    if (flags.fail || flags.failPage && body.cursor) return Response.json({error: 'PRIVATE'}, {status: 503});
    let value;
    if (body.action === 'list_native_document_packages') {
      const index = body.cursor === null ? 0 : data.pages.findIndex(row => JSON.stringify(row.nextCursor) === JSON.stringify(body.cursor)) + 1;
      value = data.pages[index];
    } else if (body.action === 'get_native_document_package_draft') value = {nativePackageDraftVersion: 1, createRequestRecovery: true, clientDetailsVersion: 1, packageId: body.packageId, package: data.drafts[body.packageId] ?? null};
    else throw Error('Unexpected mutation');
    return Response.json({ok: true, ...value});
  }};
  const secureStore = {WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'device-only', getItemAsync: async (...args) => {storageCalls.push(['get', ...args]); return null;},
    setItemAsync: async (...args) => {storageCalls.push(['set', ...args]);}, deleteItemAsync: async (...args) => {storageCalls.push(['remove', ...args]);}};
  const runtime = createNativePackageRuntime({client, apiOptions, secureStore, uuid: {v4: () => 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'}});
  const session = runtime.createSession({userId: historyOwner, isCurrent: () => flags.current}), model = session.createHistory();
  return {data, requests, flags, storageCalls, client, apiOptions, secureStore, runtime, session, model};
}
