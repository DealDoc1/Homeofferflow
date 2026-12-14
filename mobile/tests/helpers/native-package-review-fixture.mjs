import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {loadNativePackageReview, loadNativePackagePdf} from '../../src/api/custom-document-packages.mjs';
import {createPackageDocumentReview} from '../../src/packages/package-document-review.mjs';

export const reviewOwner = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
export const reviewInput = {packageId: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', expectedVersion: 1,
  agreementIds: ['eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'], disclosureIds: []};
const bridge = `import asyncio,base64,json
from tests.test_native_package_pdf import NativePackagePdfTests
fixture=NativePackagePdfTests();fixture.setUp()
metadata=asyncio.run(fixture.fixture.run_review())
data=asyncio.run(fixture.data());content,name,headers=asyncio.run(fixture.preview(data))
print(json.dumps({'review':{'ok':True,**metadata},'pdf':base64.b64encode(content).decode(),'headers':{'Content-Type':'application/pdf','Content-Length':str(len(content)),**headers}}))
`;
export const actualPackageReview = JSON.parse(execFileSync(process.env.HOF_PYTHON || 'python3', ['-c', bridge], {
  cwd: fileURLToPath(new URL('../../../', import.meta.url)), encoding: 'utf8',
  env: {...process.env, PYTHONDONTWRITEBYTECODE: '1'}, timeout: 5000}));

export function nativePackageReviewFixture() {
  const raw = structuredClone(actualPackageReview.review), requests = [], actions = [], flags = {};
  let owner = reviewOwner, current = true, clears = 0;
  const client = {auth: {getSession: async () => ({data: {session: {access_token: 'fictional', user: {id: owner}}}})}};
  const apiOptions = {fetchImpl: async (url, init) => {
    const body = JSON.parse(init.body); requests.push(body);
    if (body.action === 'review_native_document_package') return Response.json(raw);
    if (body.action === 'get_native_document_package_draft') return Response.json({ok: true, nativePackageDraftVersion: 1,
      createRequestRecovery: true, clientDetailsVersion: 1, packageId: raw.packageId, package: raw.package});
    if (body.action === 'preview_native_document_package') return new Response(Buffer.from(actualPackageReview.pdf, 'base64'), {headers: actualPackageReview.headers});
    throw Error('Unexpected action');
  }};
  const pdfPreview = {async open(options) {actions.push(options.action); await flags.onPreview?.();
    return flags.unconfirmed ? {} : options.action === 'preview' ? {opened: true} : {dialogOpened: true};},
    async clear() {clears++;}};
  const services = {loadReview: input => loadNativePackageReview(client, reviewOwner, input, apiOptions),
    loadPdf: (review, index) => loadNativePackagePdf(client, reviewOwner, review, index, apiOptions),
    preview: options => pdfPreview.open(options), clearPreview: () => pdfPreview.clear()};
  const model = createPackageDocumentReview({userId: reviewOwner, input: reviewInput, services, isCurrent: () => current});
  return {raw, client, apiOptions, pdfPreview, model, services, flags, requests, actions,
    setOwner: value => {owner = value;}, setCurrent: value => {current = value;}, clears: () => clears};
}
