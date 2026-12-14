import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {delimiter} from 'node:path';
import {createHash} from 'node:crypto';
import {createContractReviewApi} from '../src/contract-review/contract-review-api.mjs';
import {createContractTermScoreApi} from '../src/contract-review/contract-offer-terms.mjs';
import {createContractReviewModel} from '../src/contract-review/contract-review-model.mjs';
import {createContractReviewScreen} from '../src/contract-review/contract-review-screen.mjs';
import {listingInterviewHost} from './helpers/listing-interview-host.mjs';

const root=fileURLToPath(new URL('../../',import.meta.url));
const bridge=fileURLToPath(new URL('./helpers/contract-strength-route-bridge.py',import.meta.url));
const call=input=>JSON.parse(execFileSync(process.env.HOF_PYTHON||'python3',[bridge],{
 cwd:root,input:JSON.stringify(input),encoding:'utf8',timeout:10000,
 env:{...process.env,PYTHONDONTWRITEBYTECODE:'1',PYTHONPATH:[root,process.env.PYTHONPATH].filter(Boolean).join(delimiter)},
}));
const owner='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
function fixture(){
 const events=[],flags={owner,now:1001},source=new TextEncoder().encode('%PDF-fictional');
 const client={auth:{getSession:async()=>({data:{session:{user:{id:owner},access_token:'fictional'}}})}};
 const fetchImpl=async(url,init)=>{
  assert.equal(url,'https://www.homeofferflow.com/api/ai-offer-review?mode=contract-review');
  if(init.method==='GET')return Response.json({available:true,contractTermReviewVersion:1});
  if(init.headers['Content-Type']==='application/pdf'){
   assert.deepEqual(new Uint8Array(init.body),source);events.push('extraction-fixture');
   return Response.json(call({action:'issue'}).value);
  }
  const body=JSON.parse(init.body);events.push(body.action);
  const result=call({action:'score',body,...flags});return Response.json(result.value,{status:result.status});
 };
 const request=createContractReviewApi({client,fetchImpl,digest:async bytes=>createHash('sha256').update(bytes).digest()});
 const scoreRequest=createContractTermScoreApi({client,fetchImpl});
 const model=createContractReviewModel({userId:owner,isCurrent:()=>true,request,scoreRequest,
  choosePdf:async()=>({name:'Fictional café contract.pdf',bytes:source.slice()}),previewPdf:async()=>({opened:true})});
 const ui=listingInterviewHost({model,onClose(){}},{factory:createContractReviewScreen});
 const press=async label=>{await ui.button(label).props.onPress();ui.render();};
 const checkbox=label=>{ui.nodes.find(n=>n.props.accessibilityLabel===label).props.onPress();ui.render();};
 const ready=async()=>{
  await ui.flush();await press('Choose PDF');checkbox('I have permission to send this PDF to Google Gemini for this review.');
  await press('Review with Gemini');await press('Review and confirm extracted terms');
  ui.input('Evaluate strength as of').props.onChange('2040-01-01');ui.render();
 };
 const confirm=()=>checkbox('I verified all terms against this PDF and its attachments.');
 return{ui,model,events,flags,press,ready,confirm};
}

test('native review controls calculate the real shared score, change it after verified terms, and retire old results',async()=>{
 const f=fixture();try{
  await f.ready();assert.match(f.ui.text,/PDF page 100/);
  assert.equal(f.ui.button('Calculate uploaded contract strength').props.disabled,true);
  f.confirm();await f.press('Calculate uploaded contract strength');
  const weak=f.model.getSnapshot().strength;assert.ok(weak);assert.match(f.ui.text,new RegExp(`${weak.score}/100`));
  f.ui.input('Option period days').props.onChangeText('0');f.ui.render();
  assert.equal(f.model.getSnapshot().strength,null);assert.equal(f.model.getSnapshot().confirmed,false);
  f.model.setTerm('financing','cash');f.model.setTerm('saleContingency','no');
  f.model.setTerm('wantsConcessions','no');f.model.setTerm('concessionAmount','0');
  f.model.setTerm('appraisalAddendum','none');f.ui.render();f.confirm();
  await f.press('Calculate uploaded contract strength');
  assert.ok(f.model.getSnapshot().strength.score>weak.score);
  assert.match(f.ui.text,/saved offer and its score are unchanged/);
  assert.deepEqual(f.events,['extraction-fixture','score_uploaded_terms','score_uploaded_terms']);
  await f.press('Choose another PDF');assert.equal(f.model.getSnapshot().strength,null);
  assert.doesNotMatch(f.ui.text,/Uploaded contract strength/);
 }finally{f.ui.unmount();}
});

test('real route refuses another owner and expired proof without another extraction or stale displayed score',async()=>{
 for(const mode of ['owner','expired']){
  const f=fixture();try{
   await f.ready();f.confirm();await f.press('Calculate uploaded contract strength');assert.ok(f.model.getSnapshot().strength);
   if(mode==='owner')f.flags.owner='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';else f.flags.now=8200;
   await f.press('Calculate uploaded contract strength');assert.equal(f.model.getSnapshot().strength,null);
   assert.match(f.ui.text,/current review before scoring/);
   assert.equal(f.events.filter(e=>e==='extraction-fixture').length,1);
   assert.equal(f.events.filter(e=>e==='score_uploaded_terms').length,2);
  }finally{f.ui.unmount();}
 }
});
