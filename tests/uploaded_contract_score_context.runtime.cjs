const fs=require('node:fs'),vm=require('node:vm'),test=require('node:test'),assert=require('node:assert/strict');
const html=fs.readFileSync('index.html','utf8');
const start=html.indexOf('  function renderUploadedContractReview('),end=html.indexOf('  async function saveAiReviewPlaceholder(',start);
const source=html.slice(start,end);
class Element{
 constructor(tag='div'){this.tag=tag;this.children=[];this.listeners={};this.style={};this.hidden=false;this.disabled=false;this.textContent='';this.isConnected=true;}
 append(...nodes){this.children.push(...nodes);}prepend(n){this.children.unshift(n);}replaceChildren(...nodes){this.children=nodes;}
 addEventListener(name,fn){this.listeners[name]=fn;}remove(){this.isConnected=false;}
}
function fixture(owner='fictional-owner'){
 const panel=new Element(),status=new Element(),file=new Element('input'),hint=new Element('small'),share=new Element('input'),submit=new Element('button'),form=new Element('form'),findings=new Element('section'),calls=[];
 const state={data:{price:'400000',_lastAiReview:{score:95}}},hofAuth={session:{user:{id:owner},access_token:'fixture'},role:'agent'};
 const card=new Element('details');card.querySelector=selector=>({'[role="status"]':status,form,section:findings,small:hint})[selector];
 form.querySelector=selector=>selector==='button'?submit:file;form.elements={share};
 const ctx={hofAuth,state,window:{__hofAccountProfileEpoch:1},document:{createElement:tag=>tag==='details'?card:new Element(tag),createTextNode:text=>({textContent:text})},AbortController,setTimeout,clearTimeout,fetch:async(url,init)=>{calls.push({url,init});return {ok:true,json:async()=>init.method==='POST'?{form:'texas_resale',pageCount:100,checks:[{key:'execution',label:'Signature and initial lines',status:'needs_review',page:100,note:'Verify the visible execution rows.'}]}:{available:true}};}};
 vm.createContext(ctx);vm.runInContext(source,ctx);ctx.renderUploadedContractReview(panel);
 const ready=async()=>{card.open=true;await card.listeners.toggle();file.files=[{name:'<img onerror=bad> — café.pdf',size:1234}];share.checked=true;};
 return {panel,card,status,file,hint,share,submit,form,findings,calls,ctx,ready};
}
const text=node=>[node.textContent,...(node.children||[]).map(text)].join(' ');
test('completed upload shows its filename and document-only context while preserving offer strength and terms',async()=>{
 const f=fixture(),before=JSON.stringify(f.ctx.state);await f.ready();await f.form.listeners.submit({preventDefault(){}});
 assert.equal(JSON.stringify(f.ctx.state),before);assert.match(f.status.textContent,/offer strength score and offer terms were not changed/);
 assert.match(text(f.findings),/Document: <img onerror=bad> — café.pdf/);assert.match(text(f.findings),/Uploaded document findings/);
 assert.equal(f.findings.hidden,false);assert.equal(f.calls.length,2);assert.ok(f.calls.every(c=>c.url.endsWith('?mode=contract-review')));
 assert.match(f.card.innerHTML,/document checks are separate from your current offer’s strength score/);
 assert.equal(f.findings.children[1].innerHTML,undefined,'Filename is assigned as text, never interpreted as HTML.');
});
test('account change while a result is pending cannot display findings or alter an unrelated offer score',async()=>{
 const f=fixture();await f.ready();let complete;f.ctx.fetch=()=>new Promise(resolve=>complete=resolve);
 const work=f.form.listeners.submit({preventDefault(){}});f.ctx.hofAuth.session.user.id='other-owner';complete({ok:true,json:async()=>({form:'texas_resale',pageCount:100,checks:[]})});await work;
 assert.equal(f.findings.children.length,0);assert.equal(f.ctx.state.data._lastAiReview.score,95);
});
test('actual dashboard enables 20MB only with verified capability and sends larger files through private upload once',async()=>{
 const owner='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',id='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',f=fixture(owner);
 const helper=require('../assets/contract-review-upload.js'),{webcrypto}=require('node:crypto'),events=[];
 f.ctx.window.crypto=webcrypto;f.ctx.window.hofContractReviewUpload={limits:helper.limits,review:input=>helper.review({...input,fetchImpl:f.ctx.fetch,cryptoImpl:webcrypto})};
 f.ctx.hofAuth.client={storage:{from:bucket=>({uploadToSignedUrl:async(path,token,file)=>{events.push('storage');assert.equal(bucket,'contract-review-uploads');assert.equal(file.size,4*1024*1024);return{data:{path}};}})}};
 f.ctx.fetch=async(url,init)=>{
  if(!init.method)return Response.json({available:true,contractUploadVersion:1,maxPdfBytes:20*1024*1024,directMaxPdfBytes:3*1024*1024,maxPdfPages:100});
  const body=JSON.parse(init.body);events.push(body.action);assert.ok(init.body.length<512);
  return Response.json(body.action==='prepare_upload'?{contractUploadVersion:1,uploadId:id,maxPdfBytes:20*1024*1024,upload:{bucket:'contract-review-uploads',path:`${owner}/${id}.pdf`,token:'fixture'}}:{form:'texas_resale',pageCount:100,checks:[]});
 };
 await f.ready();assert.match(f.hint.textContent,/up to 20 MB and 100 pages/);assert.match(f.hint.textContent,/temporary private storage/);
 const content=new Uint8Array(4*1024*1024);content.set(new TextEncoder().encode('%PDF-'));f.file.files=[new File([content],'Fictional.pdf',{type:'application/pdf'})];
 const first=f.form.listeners.submit({preventDefault(){}}),second=f.form.listeners.submit({preventDefault(){}});await Promise.all([first,second]);
 assert.deepEqual(events,['prepare_upload','storage','review_upload']);assert.match(f.status.textContent,/Document checks ready/);assert.equal(f.ctx.state.data._lastAiReview.score,95);
});
test('legacy capability keeps the displayed and enforced 3MB boundary until the coordinated release is available',async()=>{
 const f=fixture();await f.ready();f.file.files=[{name:'Too large.pdf',size:4*1024*1024}];await f.form.listeners.submit({preventDefault(){}});
 assert.equal(f.status.textContent,'Choose a PDF up to 3 MB.');assert.equal(f.calls.length,1);
});
test('failed transfer clearly says no AI review was requested and restores upload controls',async()=>{
 const f=fixture('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
 f.ctx.window.crypto={subtle:{}};f.ctx.hofAuth.client={storage:{from(){}}};
 f.ctx.window.hofContractReviewUpload={limits:()=>({maxBytes:20*1024*1024}),review:async()=>{throw{code:'contract_upload_unconfirmed',reviewAttempted:false};}};
 await f.ready();f.file.files=[{size:4*1024*1024,name:'Fictional.pdf'}];await f.form.listeners.submit({preventDefault(){}});
 assert.match(f.status.textContent,/No AI review was requested/);assert.equal(f.submit.disabled,false);assert.equal(f.file.disabled,false);assert.equal(f.ctx.state.data._lastAiReview.score,95);
});
test('actual dashboard negotiates extraction and disposes source-bound terms on file or account cleanup',async()=>{
 const f=fixture(),mounts=[];let disposed=0;
 f.ctx.window.crypto={subtle:{}};f.ctx.window.hofContractOfferTerms={mount:async options=>{mounts.push(options);return()=>disposed++;}};
 f.ctx.fetch=async(url,init)=>{f.calls.push({url,init});return Response.json(init.method==='POST'?{form:'texas_resale',pageCount:12,checks:[],contractTermReviewVersion:1,termReview:{}}:{available:true,contractTermReviewVersion:1});};
 await f.ready();await f.form.listeners.submit({preventDefault(){}});
 assert.equal(f.calls[1].init.headers['X-HOF-Contract-Term-Review'],'1');assert.equal(mounts.length,1);assert.equal(mounts[0].file,f.file.files[0]);assert.equal(mounts[0].isCurrent(),true);
 f.file.listeners.change();assert.equal(disposed,1);assert.equal(f.findings.hidden,true);
 await f.form.listeners.submit({preventDefault(){}}); // permission was reset by selection change
 assert.equal(mounts.length,1);f.share.checked=true;await f.form.listeners.submit({preventDefault(){}});
 f.ctx.window.hofClearUploadedContractReview();assert.equal(disposed,2);assert.equal(f.card.isConnected,false);assert.equal(mounts[1].isCurrent(),false);
});
test('advertised version without usable browser crypto or term UI keeps legacy extraction cost',async()=>{
 const f=fixture();f.ctx.fetch=async(url,init)=>{f.calls.push({url,init});return Response.json(init.method==='POST'?{form:'texas_resale',pageCount:12,checks:[]}:{available:true,contractTermReviewVersion:1});};
 await f.ready();await f.form.listeners.submit({preventDefault(){}});assert.equal(f.calls[1].init.headers['X-HOF-Contract-Term-Review'],undefined);
});
