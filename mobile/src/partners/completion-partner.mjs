import {HOME_OFFER_FLOW_ORIGIN} from '../config/service-origin.mjs';
const unavailable=()=>new Error('Partner information is unavailable right now. You may choose any qualified provider independently.');
const text=(value,limit)=>typeof value==='string'?value.trim().slice(0,limit):'';
const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export const PARTNER_LABELS=Object.freeze({
 lender:'Lender',title:'Title / closing',inspection:'Inspection',surveyor:'Surveyor',home_warranty:'Home warranty',insurance:'Insurance',roofing:'Roofing',hvac:'HVAC',plumbing:'Plumbing',electrical:'Electrical',foundation_structural:'Foundation / structural repair',general_contractor:'General contractor / remodeling',pest_termite:'Pest / termite',septic_well:'Septic / well',restoration:'Water / fire restoration',photography_video:'Photography / video',staging:'Staging',repairs_handyman:'Repairs / handyman',cleaning:'Cleaning',moving_storage:'Moving / storage',lawn_pool:'Lawn / pool',security_smart_home:'Security / smart home',other:'Other local service'
});
export function partnerWebsite(value,{image=false}={}){
 try{const url=new URL(value);return (image?url.protocol==='https:':['https:','http:'].includes(url.protocol))&&!url.username&&!url.password?url.href:'';}catch{return '';}
}
export function projectCompletionPartner(payload){
 if(payload?.ok!==true||!Array.isArray(payload.partners)||payload.partners.length>1)throw unavailable();
 const row=payload.partners[0];
 if(!row||row.placement_tier!=='exclusive_market')return null;
 if(!uuid.test(row.id||'')||!text(row.partner_name,180))throw unavailable();
 return projectPublicPartner(row);
}
export function projectPublicPartner(row){
 if(!row||!uuid.test(row.id||'')||!text(row.partner_name,180))throw unavailable();
 const contact=text(row.public_contact_name,80),label=text(row.cta_label,80);
 const tier=row.placement_tier==='exclusive_market'?'Premier Partner':row.placement_tier==='premier'?'Featured Partner':'Partner';
 return Object.freeze({id:row.id,name:text(row.partner_name,180),category:PARTNER_LABELS[row.partner_type]||'Local service',market:text(row.market_area,100),
  description:text(row.public_description,600),contact,website:partnerWebsite(row.website_url),
  websiteLabel:label&&!/^(call|text|sms|phone)\b/i.test(label)?label:'Visit website',
  phone:/^\+[1-9][0-9]{9,14}$/.test(row.public_contact_phone||'')?'tel:'+row.public_contact_phone:'',
  headshot:partnerWebsite(row.public_headshot_url,{image:true}),logo:partnerWebsite(row.logo_url,{image:true}),
  placement:row.is_category_founder===true?(tier==='Partner'?'Founding Partner':`Founding Partner · ${tier}`):tier});
}
export async function loadCompletionPartner({fetchImpl=fetch,signal,timeoutMs=12000}={}){
 if(!Number.isFinite(timeoutMs)||timeoutMs<=0)throw new TypeError('A positive partner lookup timeout is required.');
 const controller=new AbortController();let timer;
 const abort=()=>controller.abort();signal?.addEventListener('abort',abort,{once:true});if(signal?.aborted)abort();
 try{
  return await Promise.race([(async()=>{
   if(controller.signal.aborted)throw unavailable();
   const response=await fetchImpl(`${HOME_OFFER_FLOW_ORIGIN}/api/fsbo-lead?partner_directory=1&surface=workflow`,{method:'GET',headers:{Accept:'application/json'},credentials:'omit',referrerPolicy:'no-referrer',signal:controller.signal});
   if(!response.ok||controller.signal.aborted)throw unavailable();
   const result=projectCompletionPartner(await response.json());if(controller.signal.aborted)throw unavailable();return result;
  })(),new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(unavailable());},timeoutMs);})]);
 }catch{throw unavailable();}finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);}
}
export async function openCompletionPartnerContact(partner,kind,{openURL}){
 const url=kind==='website'?partnerWebsite(partner?.website):kind==='phone'&&/^tel:\+[1-9][0-9]{9,14}$/.test(partner?.phone||'')?partner.phone:'';
 if(!url)throw unavailable();
 // No customer identifiers, session tokens, property or offer data are appended.
 await openURL(url);
}
