import {timelineEntries} from '../api/contract-timeline.mjs';
import {buildContractCalendar} from './contract-calendar.generated.mjs';
const clone=v=>JSON.parse(JSON.stringify(v));
const blank=()=>({effectiveDate:'',closingDate:'',milestones:[]});
export function createContractTimelineModel({isCurrent,services}){
 let active=true,busy=false,epoch=0,submitted=null;const listeners=new Set();
 let state={phase:'idle',checking:false,calendarSupported:typeof services.shareCalendar==='function',calendarBusy:false,calendarMessage:'',saved:null,latest:null,draft:blank(),confirmed:false,message:'',dirty:false};
 const current=()=>active&&isCurrent(),snapshot=()=>clone(state),emit=patch=>{if(!current())return;state={...state,...patch};for(const fn of listeners)fn(snapshot());};
 const adopt=saved=>{submitted=null;emit({phase:saved.canEdit?'editing':'readonly',saved,latest:null,draft:saved.tracking?clone(timelineEntries(saved.tracking)):blank(),confirmed:false,dirty:false,message:'',calendarMessage:''});};
 const same=(a,b)=>{try{return JSON.stringify(timelineEntries(a))===JSON.stringify(timelineEntries(b));}catch{return false;}};
 return Object.freeze({isCurrent:current,getSnapshot:snapshot,subscribe(fn){listeners.add(fn);return()=>listeners.delete(fn);},
  async load(){if(!current()||busy)return false;busy=true;const run=++epoch;emit({phase:'loading',message:''});try{const saved=await services.load();if(!current()||run!==epoch)return false;adopt(saved);return true;}catch{emit({phase:'error',message:'The contract timeline could not be loaded. Try again.'});return false;}finally{busy=false;}},
  change(key,value){if(!current()||busy||!['editing','saved'].includes(state.phase)||!['effectiveDate','closingDate','milestones'].includes(key))return false;emit({phase:'editing',draft:{...state.draft,[key]:clone(value)},confirmed:false,dirty:true,message:'',calendarMessage:''});return true;},
  confirm(value){if(!current()||busy||!['editing','saved'].includes(state.phase))return;emit({confirmed:value===true});},
  async save(){
   if(!current()||busy||state.phase!=='editing'||!state.saved?.canEdit||!state.confirmed)return false;
   let entries;try{entries=timelineEntries(state.draft);}catch{emit({message:'Enter a valid effective date and complete each added date with a distinct name. Use no more than 12 dates.'});return false;}
   busy=true;const run=++epoch;submitted=clone(entries);emit({phase:'saving',message:''});
   try{const saved=await services.save(state.saved,entries);if(!current()||run!==epoch)return false;adopt(saved);emit({phase:'saved',message:'Confirmed contract dates saved. Signing and contract documents are unchanged.'});return true;}
   catch{emit({phase:'uncertain',confirmed:false,message:'The save could not be confirmed, or the dates changed in another session. Check saved dates before trying again. Your entries are kept.'});return false;}
   finally{busy=false;}
  },
  async check(){
   if(!current()||busy||!['uncertain','review_latest'].includes(state.phase))return false;busy=true;const run=++epoch;emit({checking:true,message:'Checking saved dates…'});
   try{const latest=await services.load();if(!current()||run!==epoch)return false;
    if(submitted&&latest.tracking&&same(latest.tracking,submitted)&&latest.tracking.updatedAt!==state.saved?.tracking?.updatedAt){adopt(latest);emit({phase:'saved',message:'These dates are already saved. No replacement save was sent.'});}
    else emit({phase:'review_latest',latest,confirmed:false,message:'Review the latest saved dates above. Your unsaved entries are kept until you choose to use the latest dates.'});return true;
   }catch{emit({phase:'uncertain',message:'Saved dates could not be checked. Your entries are kept; no replacement save was sent.'});return false;}finally{busy=false;emit({checking:false});}
  },
  useLatest(){if(!current()||busy||state.phase!=='review_latest'||!state.latest)return false;adopt(state.latest);return true;},
  async shareCalendar(){
   if(!current()||busy||!state.calendarSupported||!state.saved?.tracking||!['editing','saved','readonly'].includes(state.phase))return false;
   busy=true;const captured=clone(state.saved);emit({calendarBusy:true,calendarMessage:''});
   const verify=async()=>{
    if(!current())throw Error('Timeline closed.');const latest=await services.load();if(!current())throw Error('Timeline closed.');
    if(latest.offerId!==captured.offerId||latest.address!==captured.address||JSON.stringify(latest.tracking)!==JSON.stringify(captured.tracking)){
     emit({phase:'review_latest',latest,confirmed:false,message:'The saved timeline changed. Review the latest saved dates above. Your entries are kept.'});throw Error('Timeline changed.');
    }
   };
   try{
    const text=buildContractCalendar({offerId:captured.offerId,property:captured.address,...captured.tracking});
    // Do not export a partial/invalid file if the canonical calendar cannot
    // represent an extreme historical date or its exclusive next-day boundary.
    const expected=[captured.tracking.effectiveDate,captured.tracking.optionDeadline,captured.tracking.closingDate,...captured.tracking.milestones.map(row=>row.date)].filter(Boolean).map(value=>value.replace(/-/g,''));
    const logical=text.replace(/\r\n /g,''),starts=[...logical.matchAll(/^DTSTART;VALUE=DATE:(\d{8})\r?$/gm)].map(row=>row[1]),ends=[...logical.matchAll(/^DTEND;VALUE=DATE:(\d{8})\r?$/gm)];
    if(!text||JSON.stringify(starts)!==JSON.stringify(expected)||ends.length!==expected.length)throw Error('Calendar dates could not be represented.');
    const result=await services.shareCalendar({text,isCurrent:current,verify});if(!current())return false;
    if(result?.dialogOpened!==true||result.action!=='share_calendar')throw Error('Calendar output unavailable.');
    emit({calendarMessage:'Calendar sharing options opened. Confirm saving or importing in the app you choose.'});return true;
   }catch{emit({calendarMessage:'Calendar sharing could not be confirmed. Your entries are kept; no calendar import is confirmed.'});return false;}
   finally{busy=false;emit({calendarBusy:false});}
  },
  dispose(){active=false;epoch++;listeners.clear();submitted=null;state={phase:'disposed',saved:null,latest:null,draft:blank(),confirmed:false,dirty:false,message:''};}
 });
}
