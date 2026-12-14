import test from 'node:test';import assert from 'node:assert/strict';
import {loadContractTimeline,saveContractTimeline,timelineEntries,projectContractTimeline} from '../src/api/contract-timeline.mjs';
import {createContractTimelineModel} from '../src/data/contract-timeline.mjs';
import {createContractTimelineScreen} from '../src/data/contract-timeline-screen.mjs';
import {listingInterviewHost} from './helpers/listing-interview-host.mjs';
import {chronologicalContractDates} from '../src/data/contract-timeline-dates.mjs';
import vm from 'node:vm';import{readFileSync}from'node:fs';
const USER='11111111-1111-4111-8111-111111111111',OFFER='22222222-2222-4222-8222-222222222222';
const entries={effectiveDate:'2026-12-10',closingDate:'2027-01-20',milestones:[{label:'Survey — 李',date:'2026-12-18'}]};
const tracking={version:2,acceptedContractConfirmed:true,...entries,optionDeadline:'2026-12-17',updatedAt:'2026-12-10T12:00:00.123456+00:00'};
const raw=()=>({nativeContractTimelineVersion:1,offerId:OFFER,address:'Fictional QA property',canEdit:true,reason:null,tracking:null});
const session=id=>({data:{session:{user:{id},access_token:'fixture'}}}),client={auth:{getSession:async()=>session(USER)}};
const saved=()=>projectContractTimeline({...raw(),tracking},OFFER);
test('owned typed GET rejects foreign/unknown receipts and strips unrelated details',async()=>{
 const calls=[];const value=await loadContractTimeline(client,USER,OFFER,{fetchImpl:async(url,init)=>{calls.push({url,init});return Response.json({...raw(),private:'PRIVATE'});}});assert.equal(value.tracking,null);assert.equal(calls[0].init.method,'GET');assert.equal(new URL(calls[0].url).searchParams.get('offer_id'),OFFER);assert.doesNotMatch(JSON.stringify(value),/PRIVATE/);
 for(const change of [{nativeContractTimelineVersion:2},{offerId:USER},{tracking:{...tracking,effectiveDate:'2026-02-30'}},{tracking:{...tracking,acceptedContractConfirmed:false}}])assert.throws(()=>projectContractTimeline({...raw(),...change},OFFER));
});
test('save uses canonical existing action and microsecond CAS, confirms owned readback, never replays401',async()=>{
 const calls=[],base={...saved(),tracking:{...tracking,updatedAt:'2026-12-09T12:00:00.999999+00:00'}};
 const result=await saveContractTimeline(client,USER,base,entries,{confirmed:true,fetchImpl:async(url,init)=>{calls.push(init);return Response.json(init.method==='POST'?{ok:true,offerId:OFFER,tracking}:{...raw(),tracking});}});
 assert.equal(result.tracking.updatedAt,tracking.updatedAt);assert.deepEqual(calls.map(x=>x.method),['POST','GET']);assert.equal(JSON.parse(calls[0].body).expectedUpdatedAt,base.tracking.updatedAt);assert.equal(JSON.parse(calls[0].body).action,'save_agent_contract_timeline');assert.equal('optionDeadline'in JSON.parse(calls[0].body),false);
 let posts=0;await assert.rejects(saveContractTimeline(client,USER,base,entries,{confirmed:true,fetchImpl:async()=>{posts++;return new Response('',{status:401});}}));assert.equal(posts,1);
});
test('confirmation/invalid dates/duplicates stop before POST; changed readback cannot claim a save',async()=>{
 let calls=0;const options={fetchImpl:async()=>{calls++;throw Error('PRIVATE');}};
 await assert.rejects(saveContractTimeline(client,USER,saved(),entries,options));assert.equal(calls,0);
 for(const input of [{...entries,effectiveDate:'2026-02-29'},{...entries,milestones:[...entries.milestones,...entries.milestones]}])assert.throws(()=>timelineEntries(input));
 await assert.rejects(saveContractTimeline(client,USER,saved(),entries,{confirmed:true,fetchImpl:async(url,init)=>Response.json(init.method==='POST'?{ok:true,offerId:OFFER,tracking}:{...raw(),tracking:{...tracking,closingDate:'2027-02-01'}})}));
});
test('stale account and timed-out preflight cannot dispatch a late timeline save',async()=>{
 let release,calls=0,current=true;const c={auth:{getSession:()=>new Promise(r=>{release=r;})}};
 const pending=saveContractTimeline(c,USER,saved(),entries,{confirmed:true,timeoutMs:5,isCurrent:()=>current,fetchImpl:async()=>{calls++;return Response.json({});}});
 await assert.rejects(pending);release(session(USER));await new Promise(r=>setImmediate(r));assert.equal(calls,0);
 current=false;await assert.rejects(loadContractTimeline(client,USER,OFFER,{isCurrent:()=>current,fetchImpl:async()=>{calls++;}}));assert.equal(calls,0);
});
function fixture(){let latest=raw(),writes=0,current=true,lost=false;const model=createContractTimelineModel({isCurrent:()=>current,services:{load:async()=>projectContractTimeline(latest,OFFER),save:async(base,input)=>{writes++;latest={...raw(),tracking:{...tracking,...input}};if(lost)throw Error('PRIVATE');return projectContractTimeline(latest,OFFER);}}});return{model,get writes(){return writes;},set lost(value){lost=value;},set current(value){current=value;},set latest(value){latest=value;}};}
test('native edit requires explicit confirmation, keeps manually entered milestones and saves once',async()=>{
 const f=fixture();await f.model.load();f.model.change('effectiveDate',entries.effectiveDate);f.model.change('closingDate',entries.closingDate);f.model.change('milestones',entries.milestones);assert.equal(await f.model.save(),false);assert.equal(f.writes,0);f.model.confirm(true);assert.equal(await f.model.save(),true);assert.equal(f.writes,1);assert.equal(f.model.getSnapshot().phase,'saved');assert.equal(f.model.getSnapshot().confirmed,false);f.model.dispose();assert.equal(f.model.getSnapshot().saved,null);
});
test('lost save reply checks the same record without resaving and resolves existing dates',async()=>{
 const f=fixture();await f.model.load();for(const[key,value]of Object.entries(entries))f.model.change(key,value);f.model.confirm(true);f.lost=true;await f.model.save();assert.equal(f.model.getSnapshot().phase,'uncertain');assert.equal(await f.model.save(),false);await f.model.check();assert.equal(f.model.getSnapshot().phase,'saved');assert.match(f.model.getSnapshot().message,/No replacement/);assert.equal(f.writes,1);
});
test('conflict preserves entered dates until explicit latest adoption; account disposal suppresses late save',async()=>{
 const f=fixture();await f.model.load();for(const[key,value]of Object.entries(entries))f.model.change(key,value);f.model.confirm(true);f.lost=true;await f.model.save();f.latest={...raw(),tracking:{...tracking,closingDate:'2027-03-01'}};await f.model.check();assert.equal(f.model.getSnapshot().draft.closingDate,entries.closingDate);assert.equal(f.model.getSnapshot().phase,'review_latest');assert.equal(await f.model.save(),false);f.model.useLatest();assert.equal(f.model.getSnapshot().draft.closingDate,'2027-03-01');assert.equal(f.model.getSnapshot().confirmed,false);assert.equal(f.writes,1);
 let release;const model=createContractTimelineModel({isCurrent:()=>true,services:{load:()=>new Promise(r=>{release=r;})}});const pending=model.load();model.dispose();release(saved());await pending;assert.equal(model.getSnapshot().saved,null);
});
test('actual screen uses native dates, unchecked acceptance, retained conflict review and discard protection',async()=>{
 const f=fixture(),ui=listingInterviewHost({model:f.model,onClose(){}},{factory:createContractTimelineScreen});await ui.flush();await ui.flush();assert.ok(ui.input('Effective date from signed contract'));assert.equal(ui.button('Save contract timeline').props.disabled,true);assert.match(ui.text,/Buyer signatures alone/);ui.input('Effective date from signed contract').props.onChange(entries.effectiveDate);await ui.flush();ui.button('Back to offer').props.onPress();assert.equal(ui.alerts.length,1);assert.match(ui.alerts[0][1],/unsaved entries/);ui.unmount();
});
test('actual App root keeps timeline native under account, competing-flow and cleanup guards',async()=>{
 const app=readFileSync(new URL('../App.jsx',import.meta.url),'utf8'),code=app.slice(app.indexOf('  const openNativeContractTimeline='),app.indexOf('  const openNativeAmendment='))+'\nopenNativeContractTimeline;';
 const ref={current:null},account={userId:USER,accountEpoch:1},context={useCallback:f=>f,session:{user:{id:USER}},requestGateRef:{current:{captureAccount:()=>account,isAccountCurrent:a=>a===account}},nativeFlowOpenLockRef:{current:false},nativeFlowRef:ref,nativeOfferCacheCleanupRef:{current:Promise.resolve(true)},iabsPickerCacheCleanupRef:{current:Promise.resolve(true)},createContractTimelineModel,loadContractTimeline,saveContractTimeline,supabase:client,setNativeFlow(){}};
 let guard;context.loadContractTimeline=async(c,u,id,options)=>{guard=options.isCurrent;return projectContractTimeline(raw(),id);};const open=vm.runInNewContext(code,context);assert.equal(await open(OFFER),true);assert.equal(ref.current.kind,'timeline');assert.equal(await open(OFFER),false);await ref.current.flow.load();assert.equal(guard(),true);ref.current.flow.dispose();assert.equal(guard(),false);assert.doesNotMatch(code,/Linking|openExternal/);assert.match(app,/<NativeContractTimelineScreen/);assert.match(app,/onOpenContractTimeline=\{onOpenContractTimeline\}/);
});
test('actual saved timeline orders dates chronologically without changing retained entry order or saving',async()=>{
 const f=fixture(),milestones=[{label:'Final walk-through — 李',date:'2027-01-19'},{label:'Survey',date:'2026-12-12'},{label:'Financing',date:'2026-12-17'}];
 f.latest={...raw(),tracking:{...tracking,milestones}};
 const ui=listingInterviewHost({model:f.model,onClose(){}},{factory:createContractTimelineScreen});await ui.flush();await ui.flush();
 const labels=['Effective date: 2026-12-10','Survey: 2026-12-12','Option-period date: 2026-12-17','Financing: 2026-12-17','Final walk-through — 李: 2027-01-19','Target closing: 2027-01-20'];
 const positions=labels.map(label=>ui.text.indexOf(label));assert.ok(positions.every(index=>index>=0));assert.deepEqual([...positions].sort((a,b)=>a-b),positions);
 assert.match(ui.text,/5:00 p.m. property-local deadline/);assert.match(ui.text,/Dates with the same day are listed separately/);
 assert.deepEqual(f.model.getSnapshot().draft.milestones,milestones);assert.equal(f.writes,0);ui.unmount();
});
test('date ordering preserves identical-day events, extreme/leap/DST dates and source bytes across timezones',()=>{
 const source={...tracking,effectiveDate:'0001-01-01',closingDate:'9999-12-31',optionDeadline:'2028-03-12',milestones:[{label:'Leap-day inspection',date:'2028-02-29'},{label:'DST-day survey',date:'2028-03-12'},{label:'DST-day survey',date:'2028-11-05'}]};
 const before=JSON.stringify(source),tz=process.env.TZ,expected=['0001-01-01','2028-02-29','2028-03-12','2028-03-12','2028-11-05','9999-12-31'];
 try{for(const zone of ['America/Los_Angeles','America/Chicago','Pacific/Kiritimati']){
  process.env.TZ=zone;const rows=chronologicalContractDates(source);assert.deepEqual(rows.map(row=>row.date),expected);assert.equal(new Set(rows.map(row=>row.key)).size,6);
 }}finally{if(tz===undefined)delete process.env.TZ;else process.env.TZ=tz;}
 assert.equal(JSON.stringify(source),before);assert.deepEqual(chronologicalContractDates(null),[]);
 assert.throws(()=>chronologicalContractDates({...tracking,milestones:[{label:'Invalid',date:'2026-02-30'}]}));
});
