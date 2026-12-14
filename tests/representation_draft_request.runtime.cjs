const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),crypto=require('node:crypto');
const html=fs.readFileSync('index.html','utf8');
function element(){return {dataset:{},style:{},listeners:{},children:new Map(),appended:[],appendChild(node){this.appended.push(node);},value:'',disabled:false,addEventListener(name,fn){this.listeners[name]=fn;},setAttribute(){},remove(){this.removed=true;},querySelector(selector){if(selector.includes(':checked'))return {value:'full_services'};if(!this.children.has(selector))this.children.set(selector,element());return this.children.get(selector);},querySelectorAll(){return [];}};}
(async()=>{
 for(const code of ['1507','1501']){
  const id='hof-txr'+code+'-drafts-v1';let script=html.match(new RegExp('<script id="'+id+'">([\\s\\S]*?)<\\/script>'))[1];
  const opener=code==='1507'?'openDraftDialog':'openLongDraftDialog';script=script.replace(/\}\)\(\);\s*$/,`root.__qa={open:${opener},submitDraft:${code==='1507'?'submitDraft':'submitLongDraft'}};})();`);
  const calls=[],modals=[];let fail=true;
  const document={readyState:'loading',addEventListener(){},getElementById(){return null;},createElement:()=>element(),body:{appendChild:modal=>modals.push(modal)}};
  let savedChecks=0;const window={hofOpenPreparedAgreement:async()=>{savedChecks++;},crypto:{randomUUID:()=>crypto.randomUUID()},hofAuth:{session:{user:{id:'qa'},access_token:'fixture-only'}}};
  const fetch=async(url,options)=>{assert.equal(url,'/api/admin-dashboard');calls.push(JSON.parse(options.body));if(fail)throw Error('fixture lost response');return {ok:true,json:async()=>({draft:{id:'saved-qa'}})};};
  class FormData{constructor(form){this.form=form;}get(name){return this.form.answers[name]??null;}}
  vm.runInNewContext(script,{window,document,fetch,FormData,console:{error(){}}});
  const source={id:'22222222-2222-4222-8222-222222222222',source_revision:'2026-06-15'};window.__qa.open(source);const modal=modals.at(-1),request=modal.dataset.saveRequestId;
  assert.match(request,/^[0-9a-f-]{36}$/);
  const form=element();form.answers={clientOne:'QA Buyer',clientTwo:'',marketArea:'North Texas',serviceLevel:'full_services',purchasePercentage:'2.5',intermediary:'authorized',signerPlan:'clients_and_associate'};
  const event={preventDefault(){},currentTarget:form};await window.__qa.submitDraft(event,source,modal);assert.equal(calls.length,1);assert.equal(form.querySelector('button[type="submit"]').disabled,false);
  form.answers.marketArea='Changed after an uncertain save';fail=false;await window.__qa.submitDraft(event,source,modal);assert.equal(calls.length,2);assert.equal(calls[0].requestId,request);assert.equal(calls[1].requestId,request);assert.equal(calls[1].formSourceId,source.id);assert.equal(calls[1].formCode,'TXR-'+code);assert.equal(calls[1].action,'create_txr_'+code+'_draft');
  await window.__qa.submitDraft(event,source,modal);assert.equal(calls.length,2,'confirmed save stays locked');
  window.__qa.open(source);const next=modals.at(-1);assert.notEqual(next.dataset.saveRequestId,request,'explicit new dialog starts a new request');fail=true;const freshForm=element();freshForm.answers=form.answers;await window.__qa.submitDraft({preventDefault(){},currentTarget:freshForm},source,next);const status=next.querySelector('#txr'+code+'DraftStatus'),recovery=status.appended.find(b=>b.textContent==='Check saved documents');assert.ok(recovery);const count=calls.length;await recovery.listeners.click();assert.equal(savedChecks,1);assert.equal(calls.length,count,'recovery only opens saved documents');window.__qa.open(source);const oldOwnerModal=modals.at(-1);window.hofAuth.session.user.id='other';const before=calls.length;await window.__qa.submitDraft(event,source,oldOwnerModal);assert.equal(calls.length,before,'old account modal cannot save into a new account');assert.equal(oldOwnerModal.removed,true);
 }
 console.log(JSON.stringify({ok:true,forms:2}));
})().catch(error=>{console.error(error);process.exitCode=1;});
