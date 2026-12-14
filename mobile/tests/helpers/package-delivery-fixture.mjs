import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {createPackageDelivery} from '../../src/packages/package-delivery.mjs';
import {projectNativePackageReview, loadNativePackageReview, loadNativePackageDelivery, checkNativePackageDelivery, sendNativeDocumentPackage, loadNativePackageRecoveryReview, loadNativePackageRecoveryPdf, recoverNativeDocumentPackage} from '../../src/api/custom-document-packages.mjs';

const bridge = `import asyncio,base64,json,unittest
from tests.test_native_package_delivery import NativeDeliveryFixture
from tests.test_native_package_recovery import NativeRecoveryFixture
from tests.test_signwell_delivery_adapter import USER
from lib import native_package_review as review,native_package_preparation as prep,native_document_packages as packages
async def run(f):
 meta=await f.review();body=f.confirmation(meta);empty=await f.handle(f.lookup())
 data={'action':'preview_native_document_package','nativePackageReviewVersion':1,**{k:meta[k] for k in ('packageId','expectedVersion','agreementIds','disclosureIds')},'confirmedPackageFingerprint':meta['packageFingerprint'],'documentIndex':0,'expectedSourceVersion':meta['documents'][0]['sourceVersion']}
 content,name,headers=await review.preview(USER,data,read_rows=f.read,prepare=f.api._prepare_agent_document_package_signing,signing_context=f.api._agent_document_package_signing_context,signing_available=True)
 request={'action':'get_native_document_package_preparation','nativePackageDraftVersion':1,'packageId':meta['packageId'],'expectedVersion':meta['expectedVersion']}
 async def inventory(*a,**kw):return [{'id':f.forms[0]['id'],'formCode':'TXR-1507','documentCodes':['TXR-1507'],'clientNames':['Signer'],'status':'draft','updatedAt':f.forms[0]['updated_at'],'signingAvailability':'available'}]
 plan=await prep.describe(USER,request,read_rows=f.read,list_prepared=inventory)
 async def validate(*a,**kw):return {'packageId':meta['packageId'],'compatible':True,'sent':False,'combinedSigningAvailable':True}
 valid=await prep.validate(USER,{**request,'action':'validate_native_document_package_preparation','agreementIds':meta['agreementIds'],'disclosureIds':[]},read_rows=f.read,validate_prepared=validate)
 sent=await f.handle(body);saved=await f.handle(f.lookup());checked=await f.handle(f.check(meta['packageFingerprint']))
 f.fx.documents['doc-1']['status']='completed';signed_check=await f.handle(f.check(meta['packageFingerprint']));signed=await f.handle(f.lookup())
 f.row.update(status='draft',sent_at=None);f.fx.documents['doc-1']['status']='declined';void_check=await f.handle(f.check(meta['packageFingerprint']));void=await f.handle(f.lookup())
 f.row.update(status='draft',sent_at=None);f.fx.documents['doc-1']['status']='draft';draft=await f.handle(f.lookup());draft_check=await f.handle(f.check(meta['packageFingerprint']))
 f.row.update(signwell_document_id=None);f.row['signwell_delivery_journal'].update(phase='creating',document_id='')
 unknown=await f.handle(f.lookup());unknown_check=await f.handle(f.check(meta['packageFingerprint']))
 return {'review':meta,'body':body,'empty':empty,'sent':sent,'saved':saved,'checked':checked,'signed':signed,'signedCheck':signed_check,'void':void,'voidCheck':void_check,'draft':draft,'draftCheck':draft_check,'unknown':unknown,'unknownCheck':unknown_check,'plan':plan,'valid':valid,'capabilities':packages.capabilities(),'pdf':base64.b64encode(content).decode(),'pdfHeaders':{'Content-Type':'application/pdf','Content-Length':str(len(content)),**headers}}
with NativeDeliveryFixture(unittest.TestCase()) as fixture: result=asyncio.run(run(fixture))
async def recovered(f):
 request=await f.start();meta=await f.describe(request);saved=await f.handle(f.lookup());checked=await f.handle(f.check(meta['packageFingerprint']))
 content,_,headers=await f.preview(f.preview_request(request,meta));f.fx.failure=None;sent=await f.recover(f.send_request(request,meta))
 return {'recoveryReview':meta,'recoveryInput':{k:request[k] for k in ('packageId','expectedVersion','agreementIds','disclosureIds','expectedDocumentId','expectedRequestFingerprint')},'recoveryDraft':saved,'recoveryDraftCheck':checked,'recoverySent':sent,'recoverySaved':await f.handle(f.lookup()),'recoveryPdf':base64.b64encode(content).decode(),'recoveryPdfHeaders':{'Content-Type':'application/pdf','Content-Length':str(len(content)),**headers}}
with NativeRecoveryFixture(unittest.TestCase()) as fixture: result.update(asyncio.run(recovered(fixture)))
print(json.dumps(result))
`;
export const deliveryStates = JSON.parse(execFileSync(process.env.HOF_PYTHON || 'python3', ['-c', bridge], {
  cwd: fileURLToPath(new URL('../../../', import.meta.url)), encoding: 'utf8', env: {...process.env, PYTHONDONTWRITEBYTECODE: '1'}, timeout: 5000}));
export const deliveryOwner = deliveryStates.review.package.ownerUserId;
export const deliveryInput = Object.fromEntries(['packageId', 'expectedVersion', 'agreementIds', 'disclosureIds'].map(key => [key, deliveryStates.review[key]]));

export function packageDeliveryFixture({statusOnly = false, recovery = false, transform = () => {}} = {}) {
  const scenarios = structuredClone(deliveryStates);
  if (recovery) Object.assign(scenarios, {draft: scenarios.recoveryDraft, draftCheck: scenarios.recoveryDraftCheck,
    sent: scenarios.recoverySent, saved: scenarios.recoverySaved, checked: {...scenarios.recoverySaved, statusSource: 'provider'}});
  transform(scenarios);
  const flags = {current: true, attempt: recovery ? 'draft' : 'empty'}, requests = [], views = [], storageCalls = [];
  const reviewResponse = structuredClone(scenarios.review); let authOwner = deliveryOwner;
  const client = {auth: {getSession: async () => ({data: {session: {access_token: 'fictional', user: {id: authOwner}}}})}};
  const apiOptions = {fetchImpl: async (url, init) => {
    const body = JSON.parse(init.body); requests.push(body); await flags.onRequest?.(body);
    let value;
    if (body.action === 'get_native_document_package_delivery') value = scenarios[flags.attempt];
    else if (body.action === 'check_native_document_package_delivery') {
      if (flags.checkFails) throw Error('PRIVATE');
      if (flags.checkSent) flags.attempt = 'saved';
      value = scenarios[{empty: 'empty', saved: 'checked', unknown: 'unknownCheck', draft: 'draftCheck', signed: 'signedCheck', void: 'voidCheck'}[flags.attempt]];
      if (flags.attempt === 'empty') value = {...value, packageFingerprint: body.confirmedPackageFingerprint};
    } else if (body.action === 'send_native_document_package') {
      if (flags.sendFails) {flags.attempt = flags.sendFailureAttempt || 'unknown'; return Response.json({error: 'PRIVATE'}, {status: 503});}
      flags.attempt = 'saved'; value = scenarios.sent;
    } else if (body.action === 'recover_native_document_package') {
      if (flags.recoverFails) return Response.json({error: 'PRIVATE'}, {status: 503});
      flags.attempt = 'saved'; value = scenarios.recoverySent;
    } else if (body.action === 'review_native_document_package_recovery') value = scenarios.recoveryReview;
    else if (body.action === 'preview_native_document_package_recovery') return new Response(Buffer.from(scenarios.recoveryPdf, 'base64'), {headers: scenarios.recoveryPdfHeaders});
    else if (body.action === 'review_native_document_package') value = reviewResponse;
    else if (body.action === 'preview_native_document_package') return new Response(Buffer.from(scenarios.pdf, 'base64'), {headers: scenarios.pdfHeaders});
    else if (body.action === 'get_native_document_package_draft') value = {...scenarios.capabilities, packageId: body.packageId, package: scenarios[flags.attempt].package};
    else if (body.action === 'get_native_document_package_preparation') value = scenarios.plan;
    else if (body.action === 'validate_native_document_package_preparation') value = scenarios.valid;
    else throw Error('Unexpected request');
    return Response.json({ok: true, ...structuredClone(value)});
  }};
  const guards = () => ({...apiOptions, isCurrent: () => flags.current});
  const receipt = {review: projectNativePackageReview(reviewResponse, deliveryOwner, deliveryInput), viewedDocuments: [0]};
  const services = {loadAttempt: id => loadNativePackageDelivery(client, deliveryOwner, id, guards()),
    checkAttempt: input => checkNativePackageDelivery(client, deliveryOwner, input, guards()),
    loadReview: input => loadNativePackageReview(client, deliveryOwner, input, guards()),
    loadRecoveryReview: input => loadNativePackageRecoveryReview(client, deliveryOwner, input, guards()),
    loadRecoveryPdf: (review, index) => loadNativePackageRecoveryPdf(client, deliveryOwner, review, index, guards()),
    recover: (review, confirmation) => recoverNativeDocumentPackage(client, deliveryOwner, review, confirmation, guards()),
    send: (review, confirmation) => sendNativeDocumentPackage(client, deliveryOwner, review, confirmation, guards())};
  const model = createPackageDelivery({userId: deliveryOwner, packageId: deliveryInput.packageId, receipt: statusOnly ? null : receipt, services, isCurrent: () => flags.current});
  const secureStore = {WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'device-only', getItemAsync: async key => {storageCalls.push(['get', key]); return null;},
    setItemAsync: async (key, value) => {storageCalls.push(['set', key, value]);}, deleteItemAsync: async key => {storageCalls.push(['remove', key]);}};
  const pdfPreview = {async open(options) {views.push(options.action); return options.action === 'preview' ? {opened: true} : {dialogOpened: true};}, async clear() {views.push('clear');}};
  return {flags, requests, views, storageCalls, scenarios, client, secureStore, pdfPreview, apiOptions, receipt, services, model, reviewResponse,
    setAuthOwner: value => {authOwner = value;}};
}
