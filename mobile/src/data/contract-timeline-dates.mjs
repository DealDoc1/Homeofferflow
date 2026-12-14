import {projectTimelineTracking} from '../api/contract-timeline.mjs';

// These are saved calendar days, not instants. ISO date-only strings sort
// chronologically without a device timezone or daylight-saving conversion.
export function chronologicalContractDates(tracking){
 if(tracking===null)return [];
 const saved=projectTimelineTracking(tracking);
 const rows=[{key:'effective',label:'Effective date',date:saved.effectiveDate}];
 if(saved.optionDeadline)rows.push({key:'option',label:'Option-period date',date:saved.optionDeadline});
 if(saved.closingDate)rows.push({key:'closing',label:'Target closing',date:saved.closingDate});
 saved.milestones.forEach((row,index)=>rows.push({key:'milestone:'+index,label:row.label,date:row.date}));
 return rows.map((row,index)=>({...row,index})).sort((a,b)=>a.date<b.date?-1:a.date>b.date?1:a.index-b.index)
  .map(({index,...row})=>row);
}
