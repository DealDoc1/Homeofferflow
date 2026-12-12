const test=require('node:test'),assert=require('node:assert/strict'),{webcrypto,createHash}=require('node:crypto');
const api=require('../assets/contract-offer-terms.js');
class Element{
 constructor(tag){this.tag=tag;this.children=[];this.listeners={};this.attributes={};this.hidden=false;this.value='';this.textContent='';this.isConnected=true;}
 append(...nodes){this.children.push(...nodes);}replaceChildren(...nodes){this.children=nodes;}
 addEventListener(name,fn){this.listeners[name]=fn;}setAttribute(k,v){this.attributes[k]=v;}focus(){this.focused=true;}remove(){this.isConnected=false;}
}
const text=n=>[n.textContent,...n.children.map(text)].join(' ');
const all=n=>[n,...n.children.flatMap(all)];
const hash=data=>createHash('sha256').update(data).digest('hex');
const values={offerPrice:'400000',earnestMoney:'5000',optionDays:'0',optionFee:'0',financing:'conventional',saleContingency:'no',wantsConcessions:'no',concessionAmount:'0',appraisalAddendum:'none',titlePayer:'seller',titleAmendment:'i',survey:'sellerExisting',asIs:'yes',possession:'funding',closingDate:'2040-02-01'};
function review(bytes){return{form:'texas_resale',contractTermReviewVersion:1,pageCount:100,termReview:{version:1,pdfSha256:hash(bytes),confirmationReceipt:'fictional-receipt',candidates:api.fields.map(([key])=>({key,value:values[key],status:'observed',page:100}))}};}
async function fixture(custom={}){
 const bytes=Buffer.from('%PDF-fictional'),host=new Element('main'),calls=[],state={current:true},pdf=new File([bytes],'<img onerror=bad> — café.pdf',{type:'application/pdf'}),data=review(bytes);
 const options={host,review:data,file:pdf,isCurrent:()=>state.current,headers:()=>({Authorization:'Bearer fixture'}),openPage:page=>calls.push({page}),documentImpl:{createElement:tag=>new Element(tag)},cryptoImpl:webcrypto,
 fetchImpl:async(url,init)=>{calls.push({url,init});const payload=JSON.parse(init.body);return Response.json({contractTermReviewVersion:1,pdfSha256:data.termReview.pdfSha256,ready:true,score:88,basis:'confirmed_uploaded_terms',marketMode:'terms_only',asOf:payload.asOf,strengths:['Clear terms'],risks:['Verify rights'],suggestions:['Review original']});},...custom};
 const dispose=await api.mount(options),nodes=all(host),form=nodes.find(n=>n.tag==='form'),confirm=nodes.find(n=>n.type==='checkbox'),button=nodes.find(n=>n.type==='submit'),result=nodes.find(n=>n.attributes['aria-label']==='Uploaded contract strength'),status=nodes.find(n=>n.attributes.role==='status'),inputs=Object.fromEntries(nodes.filter(n=>n.name).map(n=>[n.name,n])),asOf=nodes.find(n=>n.id==='hofContractScoreDate');
 if(asOf)asOf.value='2040-01-01';
 const submit=()=>form.listeners.submit({preventDefault(){}}),verify=()=>{confirm.checked=true;confirm.listeners.change();};
 return{bytes,host,calls,state,pdf,data,options,dispose,nodes,form,confirm,button,result,status,inputs,asOf,submit,verify};
}
test('real source SHA binds extracted terms, keeps zeros, uses safe text and explicit confirmation with cited page100',async()=>{
 const f=await fixture();assert.equal(f.button.disabled,true);assert.equal(f.inputs.optionDays.value,'0');assert.equal(f.inputs.optionFee.value,'0');
 assert.match(text(f.host),/Document: <img onerror=bad> — café.pdf/);assert.match(text(f.host),/never change contract terms to improve a score/);
 assert.equal(f.inputs.offerPrice.attributes['aria-describedby'],'hofContractTerm-offerPrice-evidence');assert.equal(f.nodes.find(n=>n.htmlFor==='hofContractTerm-offerPrice').textContent,'Offer price');
 await f.submit();assert.equal(f.calls.length,0);f.verify();await f.submit();
 assert.equal(f.result.hidden,false);assert.match(text(f.result),/Uploaded contract strength/);assert.match(text(f.result),/88/);assert.match(text(f.result),/saved offer and its score are unchanged/);
 const {url,init}=f.calls[0],payload=JSON.parse(init.body);assert.ok(url.endsWith('?mode=contract-review'));assert.equal(payload.terms.optionDays,'0');assert.equal(payload.confirmed,true);assert.equal(payload.action,'score_uploaded_terms');assert.equal(init.headers['X-HOF-Contract-Term-Review'],'1');assert.equal(init.credentials,'omit');assert.equal(init.redirect,'error');assert.equal(init.cache,'no-store');
 assert.deepEqual(Object.keys(payload).sort(),['action','asOf','confirmationReceipt','confirmed','contractTermReviewVersion','terms'].sort());
 f.nodes.find(n=>n.textContent==='Open PDF page 100').listeners.click();assert.equal(f.calls[1].page,100);f.dispose();
});
test('missing or ambiguous terms stay blank and prevent scoring; no hidden defaults or AI retry',async()=>{
 const bytes=Buffer.from('%PDF-fictional'),r=review(bytes);r.termReview.candidates[0]={key:'offerPrice',value:'',status:'needs_review',page:1};
 const f=await fixture({review:r});assert.equal(f.inputs.offerPrice.value,'');assert.match(text(f.host),/Unclear in PDF/);f.verify();await f.submit();assert.equal(f.calls.length,0);assert.equal(f.inputs.offerPrice.focused,true);assert.equal(f.result.hidden,true);f.dispose();
});
test('every term edit or date edit clears the prior score and requires renewed confirmation',async()=>{
 const f=await fixture();f.verify();await f.submit();assert.equal(f.result.hidden,false);
 f.inputs.offerPrice.value='410000';f.inputs.offerPrice.listeners.input();assert.equal(f.result.hidden,true);assert.equal(f.confirm.checked,false);assert.equal(f.button.disabled,true);
 f.verify();await f.submit();assert.equal(f.result.hidden,false);f.asOf.listeners.change();assert.equal(f.result.hidden,true);assert.equal(f.confirm.checked,false);f.dispose();
});
test('edited inputs cannot receive a late score from a noncancellable earlier response',async()=>{
 let finish;const f=await fixture({fetchImpl:()=>new Promise(resolve=>finish=resolve)});f.verify();const work=f.submit();assert.equal(f.button.disabled,true);
 f.inputs.offerPrice.value='420000';f.inputs.offerPrice.listeners.input();finish(Response.json({contractTermReviewVersion:1,pdfSha256:f.data.termReview.pdfSha256,ready:true,score:99,basis:'confirmed_uploaded_terms',marketMode:'terms_only',asOf:'2040-01-01',strengths:[],risks:[],suggestions:[]}));await work;
 assert.equal(f.result.hidden,true);assert.equal(f.confirm.checked,false);f.dispose();
});
test('account/file invalidation or disposal suppresses late responses and clears owned controls',async()=>{
 for(const mode of ['account','dispose']){
  let finish;const f=await fixture({fetchImpl:()=>new Promise(resolve=>finish=resolve)});f.verify();const work=f.submit();if(mode==='account')f.state.current=false;else f.dispose();
  finish(Response.json({contractTermReviewVersion:1,pdfSha256:f.data.termReview.pdfSha256,ready:true,score:99}));await work;assert.equal(f.result.hidden,true);
  if(mode==='dispose'){assert.ok(Object.values(f.inputs).every(n=>n.value===''));assert.equal(f.host.children[0].isConnected,false);}else f.dispose();
 }
});
test('wrong PDF bytes, duplicate keys, invalid page or choice cannot create a scoring form',async()=>{
 const bytes=Buffer.from('%PDF-fictional');
 for(const issue of ['hash','duplicate','page','choice']){
  const r=review(bytes);if(issue==='hash')r.termReview.pdfSha256='f'.repeat(64);if(issue==='duplicate')r.termReview.candidates[1]=r.termReview.candidates[0];if(issue==='page')r.termReview.candidates[0].page=101;if(issue==='choice')r.termReview.candidates.find(r=>r.key==='financing').value='invented';
  await assert.rejects(fixture({review:r}));
 }
});
test('unverified source or invalid result never displays a number, and failure is not retried',async()=>{
 for(const response of [Response.json({error:'Review the evaluation date.'},{status:400}),Response.json({contractTermReviewVersion:1,pdfSha256:'f'.repeat(64),ready:true,score:95})]){
  let calls=0;const f=await fixture({fetchImpl:async()=>{calls++;return response;}});f.verify();await f.submit();assert.equal(calls,1);assert.equal(f.result.hidden,true);assert.equal(f.button.disabled,false);f.dispose();
 }
});
test('new browser field vocabulary exactly matches the shared typed backend schema',()=>{
 const {execFileSync}=require('node:child_process');const schema=JSON.parse(execFileSync('python3',['-c','import json; from lib.contract_offer_terms import FIELDS; print(json.dumps(FIELDS))'],{encoding:'utf8'}));
 assert.deepEqual(api.fields.map(f=>f[0]),Object.keys(schema));for(const [key,,type,choices]of api.fields){assert.equal(type,schema[key].type);if(choices)assert.deepEqual(choices.map(c=>c[0]),schema[key].choices);}
});
