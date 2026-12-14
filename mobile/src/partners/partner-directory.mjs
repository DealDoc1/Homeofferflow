import {HOME_OFFER_FLOW_ORIGIN} from '../config/service-origin.mjs';
import {PARTNER_LABELS,projectPublicPartner} from './completion-partner.mjs';
const unavailable=()=>Error('Provider information could not be loaded. Try again.');
export function projectPartnerDirectory(payload){
 if(payload?.ok!==true||!Array.isArray(payload.partners)||payload.partners.length>Object.keys(PARTNER_LABELS).length*3)throw unavailable();
 const seen=new Set(),categories=new Map();
 return payload.partners.map(row=>{
  if(!row||!Object.hasOwn(PARTNER_LABELS,row.partner_type)||!['exclusive_market','premier','founding','featured','core'].includes(row.placement_tier))throw unavailable();
  const profile=projectPublicPartner(row),key=profile.id.toLowerCase();
  const group=categories.get(row.partner_type)||{count:0,founder:0,premier:0};
  group.count++;if(row.is_category_founder===true)group.founder++;if(row.placement_tier==='exclusive_market')group.premier++;
  if(seen.has(key)||group.count>3||group.founder>1||group.premier>1)throw unavailable();
  seen.add(key);categories.set(row.partner_type,group);
  return Object.freeze({...profile,categoryKey:row.partner_type});
 });
}
export function filterPartnerDirectory(rows,query='',category=''){
 const terms=String(query).trim().slice(0,200).toLocaleLowerCase().split(/\s+/u).filter(Boolean);
 return rows.filter(row=>(!category||row.categoryKey===category)&&terms.every(term=>[row.name,row.category,row.market,row.contact,row.description].join(' ').toLocaleLowerCase().includes(term)));
}
export async function loadPartnerDirectory({fetchImpl=fetch,signal,timeoutMs=12000}={}){
 if(!Number.isFinite(timeoutMs)||timeoutMs<=0)throw TypeError('A positive directory timeout is required.');
 const controller=new AbortController();let timer;
 const abort=()=>controller.abort();signal?.addEventListener('abort',abort,{once:true});if(signal?.aborted)abort();
 try{return await Promise.race([(async()=>{
  if(controller.signal.aborted)throw unavailable();
  const response=await fetchImpl(`${HOME_OFFER_FLOW_ORIGIN}/api/fsbo-lead?partner_directory=1&surface=directory`,{method:'GET',headers:{Accept:'application/json'},credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal:controller.signal});
  if(!response.ok||controller.signal.aborted)throw unavailable();
  const result=projectPartnerDirectory(await response.json());if(controller.signal.aborted)throw unavailable();return result;
 })(),new Promise((_,reject)=>{timer=setTimeout(()=>{abort();reject(unavailable());},timeoutMs);})]);}
 catch{throw unavailable();}finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);controller.abort();}
}
