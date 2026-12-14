import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {loadBillingHistory,projectBillingInvoice} from '../src/api/billing-history.mjs';
import {downloadBillingInvoicePdf,MAX_BILLING_PDF_BYTES} from '../src/api/billing-invoice-pdf.mjs';
import {createBillingInvoiceDocuments} from '../src/billing/billing-invoice-documents.mjs';
import {createBillingHistory} from '../src/billing/billing-history.mjs';
import {createBillingHistoryCard} from '../src/billing/billing-history-card.mjs';
import {createNativePackagePdfPreview} from '../src/packages/native-package-pdf-preview.mjs';
import {createNativePdfOutput} from '../src/api/native-pdf-output.mjs';
import {listingInterviewHost} from './helpers/listing-interview-host.mjs';
const user='11111111-1111-4111-8111-111111111111',bytes=()=>new TextEncoder().encode('%PDF-1.7\nFICTIONAL INVOICE QA ONLY\n%%EOF\n');
const session=(id=user)=>({data:{session:{user:{id},access_token:'fictional'}}}),client={auth:{getSession:async()=>session()}};
const invoice=()=>({invoiceId:'in_fixture1',number:'Invoice 1',amountPaid:2499,currency:'usd',createdAt:'2026-12-08T00:00:00Z',paidAt:'2026-12-08T00:00:00Z',detailsHash:'a'.repeat(64),pdfAvailable:true});
const digest=async value=>createHash('sha256').update(value).digest();
const deferred=()=>{let resolve;const promise=new Promise(r=>resolve=r);return{promise,resolve};};
const response=(patch={})=>{const body=bytes(),headers=new Headers({'content-type':'application/pdf','content-length':String(body.length),'x-hof-billing-pdf-version':'1','x-hof-invoice-id':'in_fixture1','x-hof-invoice-details-hash':'a'.repeat(64),'x-hof-pdf-sha256':createHash('sha256').update(body).digest('hex'),...patch});return{ok:true,status:200,headers,arrayBuffer:async()=>body.buffer};};
test('actual native history and PDF adapters round-trip actual GET handler and owned original service',async()=>{
 const calls=[];const fetchImpl=async(url,init)=>{calls.push(init.method);const parsed=new URL(url);const r=JSON.parse(execFileSync('python3',[new URL('./helpers/billing-history-bridge.py',import.meta.url).pathname],{encoding:'utf8',input:JSON.stringify({path:parsed.pathname+parsed.search,authorization:init.headers.Authorization})}));return{ok:r.status===200,status:r.status,headers:new Headers(r.headers),json:async()=>r.body,arrayBuffer:async()=>Uint8Array.from(Buffer.from(r.pdfBase64,'base64')).buffer};};
 const page=await loadBillingHistory(client,user,{fetchImpl});assert.equal(page.invoices[0].pdfAvailable,true);const value=await downloadBillingInvoicePdf(client,user,page.invoices[0],{digest,fetchImpl});assert.deepEqual(value,bytes());assert.deepEqual(calls,['GET','GET']);value.fill(0);
});
test('missing/old capability cannot download and invalid optional metadata cannot become a PDF action',async()=>{
 const old=invoice();delete old.pdfAvailable;delete old.detailsHash;assert.equal(projectBillingInvoice(old).pdfAvailable,false);let calls=0;
 await assert.rejects(downloadBillingInvoicePdf(client,user,old,{digest,fetchImpl:()=>{calls++;}}));assert.equal(calls,0);
 for(const row of [{...invoice(),detailsHash:'bad'},{...invoice(),pdfAvailable:'yes'},{...invoice(),detailsHash:undefined}])assert.throws(()=>projectBillingInvoice(row));
});
test('PDF transport requires all identity/version/details/content headers before accepting original bytes',async()=>{
 for(const patch of [{'x-hof-billing-pdf-version':'2'},{'x-hof-invoice-id':'in_other'},{'x-hof-invoice-details-hash':'b'.repeat(64)},{'x-hof-pdf-sha256':'bad'},{'x-hof-pdf-sha256':'b'.repeat(64)},{'content-type':'text/html'},{'content-length':String(MAX_BILLING_PDF_BYTES+1)},{'content-length':'5'}])await assert.rejects(downloadBillingInvoicePdf(client,user,invoice(),{digest,fetchImpl:async()=>response(patch)}),{code:'billing_pdf_unconfirmed'});
});
test('stale account, noncancellable body and external cancellation cannot expose PDF data',async()=>{
 let current=true;const wait=deferred();const work=downloadBillingInvoicePdf(client,user,invoice(),{digest,isCurrent:()=>current,fetchImpl:()=>wait.promise});await new Promise(r=>setImmediate(r));current=false;wait.resolve(response());await assert.rejects(work,{code:'account_changed'});
 await assert.rejects(downloadBillingInvoicePdf(client,user,invoice(),{digest,timeoutMs:5,fetchImpl:async()=>({...response(),arrayBuffer:()=>new Promise(()=>{})})}),{code:'billing_pdf_unconfirmed'});
 const cancel=new AbortController();const hung=downloadBillingInvoicePdf(client,user,invoice(),{digest,signal:cancel.signal,fetchImpl:()=>new Promise(()=>{})});cancel.abort();await assert.rejects(hung,{code:'billing_pdf_unconfirmed'});
});
test('old server health JSON never becomes a PDF or a POST/portal fallback',async()=>{
 let methods=[];await assert.rejects(downloadBillingInvoicePdf(client,user,invoice(),{digest,fetchImpl:async(_,init)=>{methods.push(init.method);return{ok:true,status:200,headers:new Headers({'content-type':'application/json'}),json:async()=>({ok:true})};}}),{code:'billing_pdf_unconfirmed'});assert.deepEqual(methods,['GET']);
});
test('private invoice output passes original bytes, clears caller copies and ignores obsolete context cleanup',async()=>{
 const snapshots=[],clear=[];const preview={open:async value=>{snapshots.push(value.bytes.slice());return value.action==='preview'?{opened:true}:{dialogOpened:true,action:value.action};},clear:async()=>{clear.push(true);return true;}};
 const service=createBillingInvoiceDocuments({preview}),a={},b={};
 for(const action of ['preview','print','share']){const body=bytes();await service.open({context:a,action,load:async()=>body});assert.deepEqual(snapshots.at(-1),bytes());assert.ok(body.every(v=>v===0));}
 await service.open({context:b,load:async()=>bytes()});assert.equal(await service.clear(a),true);assert.equal(clear.length,0);await service.clear(b);assert.equal(clear.length,1);
});
test('duplicate outputs are blocked; hide cancellation prevents a late load opening another view',async()=>{
 const wait=deferred(),events=[];const service=createBillingInvoiceDocuments({preview:{open:async()=>{events.push('open');return{opened:true};},clear:async()=>true}}),context={};let signal;
 const work=service.open({context,load:async(_,value)=>{signal=value;return wait.promise;}});await new Promise(r=>setImmediate(r));
 await assert.rejects(service.open({context:{},load:async()=>bytes()}),/still finishing/);await service.clear(context);assert.equal(signal.aborted,true);const body=bytes();wait.resolve(body);await assert.rejects(work);assert.deepEqual(events,[]);assert.ok(body.every(v=>v===0));
});
test('failed cleanup blocks new output before loading data and cannot pretend a print succeeded',async()=>{
 let loads=0;const service=createBillingInvoiceDocuments({preview:{open:async()=>({dialogOpened:false}),clear:async()=>false}}),context={};
 await assert.rejects(service.open({context,action:'print',load:async()=>bytes()}));
 await assert.rejects(service.open({context:{},load:async()=>{loads++;return bytes();}}));assert.equal(loads,0);
});
test('history actions require the current displayed invoice and explicit action, suppress duplicates and clean on hide',async()=>{
 const requests=[],clears=[];const wait=deferred();const model=createBillingHistory({load:async()=>({invoices:[invoice()],hasMore:false,nextCursor:null,hasBillingProfile:true}),openPdf:input=>{requests.push(input);return wait.promise;},clearPdf:async input=>{clears.push(input);return true;}});
 await model.open();assert.equal(await model.output('in_other','a'.repeat(64),'print'),false);assert.equal(await model.output('in_fixture1','b'.repeat(64),'print'),false);const work=model.output('in_fixture1','a'.repeat(64),'print');await model.output('in_fixture1','a'.repeat(64),'print');assert.equal(requests.length,1);wait.resolve({dialogOpened:true,action:'print'});await work;assert.match(model.getSnapshot().documentMessage,/Print dialog opened/);assert.doesNotMatch(model.getSnapshot().documentMessage,/printed|sent/);model.hide();assert.equal(clears[0].context,requests[0].context);model.dispose();
});
test('actual native row exposes Open/Print/Share only with compatible capability and keeps results honest',async()=>{
 const actions=[];const ui=listingInterviewHost({onLoad:async()=>({invoices:[invoice()],hasMore:false,nextCursor:null,hasBillingProfile:true}),onOpenPdf:async({action})=>{actions.push(action);return action==='preview'?{opened:true}:{dialogOpened:true,action};},onClearPdf:async()=>true},{factory:createBillingHistoryCard});
 await ui.button('View paid invoice history').props.onPress();ui.render();
 for(const [label,action]of [['Open','preview'],['Print','print'],['Share','share']]){await ui.button(label+' invoice PDF — Invoice 1').props.onPress();ui.render();assert.equal(actions.at(-1),action);}
 assert.match(ui.text,/Sharing options opened/);assert.doesNotMatch(ui.text,/successfully sent|successfully printed/);ui.unmount();
});
test('invoice-specific private file uses existing native OS output unchanged and is removed on clear',async()=>{
 const files=new Map(),events=[];class File{constructor(cache,name){this.uri=cache+name;}get exists(){return files.has(this.uri);}async create(){files.set(this.uri,new Uint8Array());}async write(value){files.set(this.uri,value.slice());}async delete(){files.delete(this.uri);}async preview(){events.push(['preview',files.get(this.uri).slice()]);}static async canPreview(){return true;}}
 const output=createNativePdfOutput({File,Print:{printAsync:async({uri})=>events.push(['print',files.get(uri).slice()])},Sharing:{isAvailableAsync:async()=>true,shareAsync:async uri=>events.push(['share',files.get(uri).slice()])}});
 const preview=createNativePackagePdfPreview({File,Paths:{cache:'file:///private/cache/'},output,fileName:'homeofferflow-invoice.pdf'});const service=createBillingInvoiceDocuments({preview}),context={};
 for(const action of ['preview','print','share'])await service.open({context,action,load:async()=>bytes()});
 assert.deepEqual(events.map(row=>row[0]),['preview','print','share']);for(const [,body]of events)assert.deepEqual(body,bytes());assert.ok(files.has('file:///private/cache/homeofferflow-invoice.pdf'));assert.equal(files.size,1);await service.clearAll();assert.equal(files.size,0);
 assert.throws(()=>createNativePackagePdfPreview({File,Paths:{cache:'file:///private/cache/'},output,fileName:'../invoice.pdf'}));
});
test('root cleanup covers invoice cache and Profile callbacks preserve account-scoped native output',()=>{
 const app=readFileSync(new URL('../App.jsx',import.meta.url),'utf8');assert.match(app,/nativeBillingDocuments.clearAll\(\)/);assert.match(app,/onOpenBillingPdf=\{openMyBillingPdf\}/);assert.match(app,/onClearBillingPdf=\{clearMyBillingPdf\}/);assert.match(app,/requestGateRef.current.isAccountCurrent\(account\)&&isCurrent\(\)/);assert.match(app,/fileName:'homeofferflow-invoice.pdf'/);
});
test('legacy unavailable projection is idempotent and cleanup finishes before replacement file activity',async()=>{
 const legacy=invoice();delete legacy.pdfAvailable;delete legacy.detailsHash;const checked=projectBillingInvoice(legacy);assert.deepEqual(projectBillingInvoice(checked),checked);
 const wait=deferred(),events=[];const service=createBillingInvoiceDocuments({preview:{open:async()=>({opened:true}),clear:async()=>{events.push('clear-start');await wait.promise;events.push('clear-done');return true;}}}),a={},b={};
 await service.open({context:a,load:async()=>bytes()});const clearing=service.clear(a);
 const opening=service.open({context:b,load:async()=>{events.push('new-load');return bytes();}});await new Promise(r=>setImmediate(r));assert.deepEqual(events,['clear-start']);wait.resolve();await clearing;await opening;assert.deepEqual(events,['clear-start','clear-done','new-load']);assert.equal(await service.clear(a),true);
});
