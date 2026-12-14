import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {packageDeliveryFixture, deliveryOwner} from './package-delivery-fixture.mjs';
import {loadNativeCompletedPackagePdf} from '../../src/api/custom-document-packages.mjs';
const bridge = `import asyncio,base64,json,unittest
from tests.test_native_package_documents import CompletedFixture
async def run(f):
 request=await f.start();content,name,headers=await f.download(request)
 return {'request':request,'attempt':await f.handle(f.lookup()),'pdf':base64.b64encode(content).decode(),'headers':{'Content-Type':'application/pdf','Content-Length':str(len(content)),**headers}}
with CompletedFixture(unittest.TestCase()) as f:result=asyncio.run(run(f))
print(json.dumps(result))`;
export const completedPackageData = JSON.parse(execFileSync(process.env.HOF_PYTHON || 'python3', ['-c', bridge], {
  cwd: fileURLToPath(new URL('../../../', import.meta.url)), encoding: 'utf8', env: {...process.env, PYTHONDONTWRITEBYTECODE: '1'}, timeout: 5000}));
export function completedPackageFixture() {
  const f = packageDeliveryFixture({statusOnly: true}), data = structuredClone(completedPackageData), buffers = [], viewed = [];
  f.scenarios.signed = data.attempt; f.scenarios.signedCheck = {...data.attempt, statusSource: 'provider'}; f.flags.attempt = 'signed';
  const fetch = f.apiOptions.fetchImpl;
  f.apiOptions.fetchImpl = async (url, init) => {
    const body = JSON.parse(init.body);
    if (body.action !== 'download_native_document_package_pdf') return fetch(url, init);
    f.requests.push(body); await f.flags.onRequest?.(body);
    if (f.flags.downloadFails) return Response.json({error: 'PRIVATE'}, {status: 503});
    const response = new Response(Buffer.from(data.pdf, 'base64'), {headers: data.headers});
    let readingFallback=false;
    const reader = response.body.getReader.bind(response.body);
    response.body.getReader = () => {const active=reader(),readChunk=active.read.bind(active);active.read=async()=>{const part=await readChunk();if(!readingFallback&&part.value instanceof Uint8Array)buffers.push(part.value);return part;};return active;};
    const read = response.arrayBuffer.bind(response); response.arrayBuffer = async () => {readingFallback=true;try{const buffer = await read(); buffers.push(new Uint8Array(buffer)); return buffer;}finally{readingFallback=false;}};
    return response;
  };
  const preview = f.pdfPreview.open;
  f.pdfPreview.open = async options => {viewed.push(new Uint8Array(options.bytes)); await f.flags.onPreview?.(options);
    if (f.flags.previewFails) throw Error('PRIVATE'); return preview(options);};
  f.services.loadCompletedPdf = attempt => loadNativeCompletedPackagePdf(f.client, deliveryOwner, attempt, {...f.apiOptions, isCurrent: () => f.flags.current});
  f.services.preview = options => f.pdfPreview.open(options); f.services.clearPreview = () => f.pdfPreview.clear();
  return {...f, data, buffers, viewed};
}
