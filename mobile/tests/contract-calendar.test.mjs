import test from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';
import {readFileSync} from 'node:fs';import {execFileSync} from 'node:child_process';import{fileURLToPath}from'node:url';
import {buildContractCalendar} from '../src/data/contract-calendar.generated.mjs';
import {createNativeContractCalendar} from '../src/api/native-contract-calendar.mjs';
import {createContractTimelineModel} from '../src/data/contract-timeline.mjs';
import {createContractTimelineScreen} from '../src/data/contract-timeline-screen.mjs';
import {listingInterviewHost} from './helpers/listing-interview-host.mjs';
const root=new URL('../../',import.meta.url),source=readFileSync(new URL('assets/under-contract-companion.js',root),'utf8'),window={};vm.runInNewContext(source,{window,Date});
const options={offerId:'22222222-2222-4222-8222-222222222222',property:'Fictional QA — José 李',effectiveDate:'2026-03-07',optionDeadline:'2026-03-14',closingDate:'2026-04-07',milestones:[{label:'Survey, report; \\ line\nBEGIN:VEVENT',date:'2026-03-15'}]};
const stable=text=>text.replace(/DTSTAMP:[^\r\n]+/g,'DTSTAMP:FIXED');
const calendar=()=>buildContractCalendar(options);
test('native calendar is generated from website functions and matches exact output across branches',()=>{
 execFileSync('python3',[fileURLToPath(new URL('scripts/build_native_contract_calendar.py',root)),'--check']);
 for(const input of [options,{...options,optionDeadline:'',closingDate:'',milestones:[]},{...options,property:'李😀é'.repeat(100),effectiveDate:'2024-02-29'}]){
  const value=buildContractCalendar(input);assert.equal(stable(value),stable(window.hofUnderContract.buildCalendar(input)));assert.match(value,/DTEND;VALUE=DATE:20260308|DTEND;VALUE=DATE:20240301/);assert.doesNotMatch(value,/BEGIN:VALARM|ATTENDEE/);
  assert.ok(value.split('\r\n').every(line=>Buffer.byteLength(line,'utf8')<=75));
 }
 const unfolded=calendar().replace(/\r\n /g,'');assert.match(unfolded,/Survey\\, report\\; \\\\ line\\nBEGIN:VEVENT/);
});
function files(){
 const data=new Map(),events=[],state={current:true,noopDelete:false,corrupt:false,available:true,writeGate:null,shareGate:null,failShare:false};
 class File{
  constructor(base,name){this.uri='file:///cache/'+name;}
  get exists(){return data.has(this.uri);}get size(){return Buffer.byteLength(data.get(this.uri)||'');}
  async create(){events.push('create');if(this.exists)throw Error('exists');data.set(this.uri,'');}
  async write(text){events.push('write');if(state.writeGate)await state.writeGate;data.set(this.uri,text);}
  async text(){return state.corrupt?'corrupted':data.get(this.uri);}
  async delete(){events.push('delete');if(!state.noopDelete)data.delete(this.uri);}
 }
 const dialogs=[],Sharing={isAvailableAsync:async()=>state.available,shareAsync:async(uri,options)=>{dialogs.push({uri,options});if(state.shareGate)await state.shareGate;if(state.failShare)throw Error('fixture');}};
 const output=createNativeContractCalendar({File,Paths:{cache:'cache'},Sharing});
 return{data,events,state,dialogs,output,input:{text:calendar(),isCurrent:()=>state.current,verify:async()=>{}}};
}
test('native output verifies exact private file and shares only through the calendar sheet',async()=>{
 const f=files();let reads=0;const result=await f.output.share({...f.input,verify:async()=>{reads++;}});assert.equal(reads,2);assert.deepEqual(result,{dialogOpened:true,action:'share_calendar'});assert.equal(f.dialogs.length,1);assert.equal(f.dialogs[0].options.mimeType,'text/calendar');assert.equal(f.dialogs[0].options.UTI,'public.calendar-event');assert.equal([...f.data.values()][0],f.input.text);assert.equal(await f.output.clear(),true);assert.equal(f.data.size,0);
});
test('changed saved data before sheet opening removes file without disclosing stale dates',async()=>{
 const f=files();let reads=0;await assert.rejects(f.output.share({...f.input,verify:async()=>{if(++reads===2)throw Error('changed');}}));assert.equal(f.dialogs.length,0);assert.equal(f.data.size,0);
});
test('late writes are cancelled by cleanup and keep new output blocked until actual removal',async()=>{
 const f=files();let release;f.state.writeGate=new Promise(r=>{release=r;});const pending=f.output.share(f.input);await new Promise(r=>setImmediate(r));assert.ok(f.events.includes('write'));const cleanup=f.output.clear();await assert.rejects(f.output.share(f.input));release();await assert.rejects(pending);assert.equal(await cleanup,true);assert.equal(f.dialogs.length,0);assert.equal(f.data.size,0);
});
test('no-op deletion reports failure, blocks replacement, and can recover after verified cleanup',async()=>{
 const f=files();await f.output.share(f.input);f.state.noopDelete=true;assert.equal(await f.output.clear(),false);await assert.rejects(f.output.share(f.input));assert.equal(f.dialogs.length,1);f.state.noopDelete=false;assert.equal(await f.output.clear(),true);await f.output.share(f.input);assert.equal(f.dialogs.length,2);await f.output.clear();
});
test('unavailable sharing, corrupt readback and failed sheet do not leave partial private files',async()=>{
 for(const key of ['available','corrupt','failShare']){const f=files();f.state[key]=key==='available'?false:true;await assert.rejects(f.output.share(f.input));assert.equal(f.data.size,0);if(key!=='failShare')assert.equal(f.dialogs.length,0);}
});
test('double taps are single-flight and account changes while the sheet is pending never report success',async()=>{
 const f=files();let release;f.state.shareGate=new Promise(r=>{release=r;});const pending=f.output.share(f.input);await new Promise(r=>setImmediate(r));await assert.rejects(f.output.share(f.input));f.state.current=false;release();await assert.rejects(pending);assert.equal(f.dialogs.length,1);assert.equal(f.data.size,0);
});
const tracking={version:2,acceptedContractConfirmed:true,effectiveDate:options.effectiveDate,optionDeadline:options.optionDeadline,closingDate:options.closingDate,milestones:[],updatedAt:'2026-12-10T12:00:00+00:00'};
const saved=()=>({offerId:options.offerId,address:options.property,canEdit:true,reason:null,tracking:structuredClone(tracking)});
function modelFixture(){let latest=saved(),loads=0;const outputs=[],file=files();const model=createContractTimelineModel({isCurrent:()=>true,services:{load:async()=>{loads++;return structuredClone(latest);},save:async()=>{throw Error('Must not save');},shareCalendar:async input=>{outputs.push(input.text);return file.output.share(input);}}});return{model,outputs,file,get loads(){return loads;},set latest(value){latest=value;}};}
test('sharing dirty form exports only current saved dates with fresh checks, never autosaves entries',async()=>{
 const f=modelFixture();await f.model.load();f.model.change('closingDate','2027-01-01');assert.equal(await f.model.shareCalendar(),true);assert.equal(f.loads,3);assert.match(f.outputs[0],/DTSTART;VALUE=DATE:20260407/);assert.doesNotMatch(f.outputs[0],/20270101/);assert.equal(f.model.getSnapshot().draft.closingDate,'2027-01-01');assert.match(f.model.getSnapshot().calendarMessage,/Confirm saving or importing/);await f.file.output.clear();
});
test('new saved version stops calendar output and exposes explicit latest adoption with entries retained',async()=>{
 const f=modelFixture();await f.model.load();f.model.change('closingDate','2027-01-01');f.latest={...saved(),tracking:{...tracking,updatedAt:'2026-12-10T13:00:00+00:00'}};assert.equal(await f.model.shareCalendar(),false);assert.equal(f.file.dialogs.length,0);assert.equal(f.model.getSnapshot().phase,'review_latest');assert.equal(f.model.getSnapshot().draft.closingDate,'2027-01-01');assert.equal(f.file.data.size,0);f.model.useLatest();assert.equal(f.model.getSnapshot().draft.closingDate,tracking.closingDate);
});
test('unrepresentable early dates or exclusive next-day overflow never export a partial calendar',async()=>{
 for(const effectiveDate of ['0001-01-01','9999-12-31']){const f=modelFixture();f.latest={...saved(),tracking:{...tracking,effectiveDate,optionDeadline:'',closingDate:'',milestones:[]}};await f.model.load();assert.equal(await f.model.shareCalendar(),false);assert.equal(f.file.dialogs.length,0);assert.equal(f.file.data.size,0);}
});
test('actual screen labels output as last-saved and does not offer a calendar before dates exist',async()=>{
 const f=modelFixture(),ui=listingInterviewHost({model:f.model,onClose(){}},{factory:createContractTimelineScreen});await ui.flush();await ui.flush();assert.ok(ui.button('Share saved calendar'));assert.match(ui.text,/Uses the last saved dates/);await ui.button('Share saved calendar').props.onPress();await ui.flush();assert.match(ui.text,/Calendar sharing options opened/);assert.doesNotMatch(ui.text,/Calendar imported successfully/);await f.file.output.clear();ui.unmount();
 const empty=createContractTimelineModel({isCurrent:()=>true,services:{load:async()=>({...saved(),tracking:null}),shareCalendar:async()=>{throw Error('must not share');}}});await empty.load();assert.equal(await empty.shareCalendar(),false);empty.dispose();
});
