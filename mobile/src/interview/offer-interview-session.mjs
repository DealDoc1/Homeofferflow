import {createFullOfferCreateRecovery} from '../data/full-offer-create-recovery.mjs';
import {accountChangedError} from '../auth/session-recovery-fetch.mjs';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const fail=(message,code)=>Object.assign(new Error(message),{code});
const copy=value=>JSON.parse(JSON.stringify(value));
let nextContext=0;

// One immutable owner, epoch and logical interview per session. Never change
// this object's owner/source props to repurpose a mounted dirty interview.
export function createOfferInterviewSession({userId,mode='new',offerId=null,role='agent',profileDefaults=null,isCurrent=()=>true,storage,createRequestId,loadOffer,saveOffer,timeoutMs=35_000}){
  if(!UUID.test(userId||'')||!['new','edit','terms'].includes(mode)||mode!=='new'&&!UUID.test(offerId||'')||!['agent','investor','homebuyer'].includes(role)||!Number.isFinite(timeoutMs)||timeoutMs<=0)throw new TypeError('A valid fixed interview context is required.');
  const defaults=profileDefaults?copy(profileDefaults):null;
  const inspect=(owner,identity,options)=>loadOffer(owner,identity,{...options,mode:'inspect'});
  const recovery=createFullOfferCreateRecovery({storage,createRequestId,loadOffer:inspect,saveOffer});
  let alive=true,source=null,opening=null,busy=false,recoveredId=null;
  const check=()=>{if(!alive||!isCurrent())throw accountChangedError();};
  const snapshot=()=>{check();return source?copy({...source,recovered:!!recoveredId,requestedMode:mode}):null;};
  async function operation(task){
    check();if(busy)throw fail('An offer request is already in progress. Wait for its result.','draft_request_pending');
    busy=true;let active=true,timer;
    const current=()=>{check();if(!active)throw fail('This offer request could not be confirmed. Your entries are still here.','draft_save_unconfirmed');return true;};
    const work=Promise.resolve().then(()=>{current();return task(current);});
    try{return await Promise.race([work,new Promise((_,reject)=>{timer=setTimeout(()=>{active=false;reject(fail('This offer request could not be confirmed. Your entries are still here.','draft_save_unconfirmed'));},timeoutMs);})]);}
    finally{active=false;clearTimeout(timer);busy=false;}
  }
  const validSource=(value,{id,terms=false}={})=>{
    if(!value||typeof value!=='object'||!value.data||Array.isArray(value.data)||typeof value.data!=='object'||!['agent','investor','homebuyer'].includes(value.role)||value.sourceId!==id||value.id!==(terms?null:id)||value.version!==null&&(typeof value.version!=='string'||!value.version))throw fail('This offer could not be loaded. Refresh your offers and try again.','invalid_offer_source');
    return copy(value);
  };
  return {
    key:`offer-interview-${++nextContext}`,
    open(){
      try{check();}catch(error){return Promise.reject(error);}
      if(source)return Promise.resolve(snapshot());if(opening)return opening;
      opening=operation(async current=>{
        let loaded,nextRecovered=null;
        if(mode==='edit')loaded=validSource(await inspect(userId,offerId,{isCurrent:current}),{id:offerId});
        else{
          const result=await recovery.recover({userId,isCurrent:current});current();
          if(result.kind==='saved_offer'){
            loaded=validSource(result.offer,{id:result.requestId});nextRecovered=result.requestId;
          }else if(mode==='terms')loaded=validSource(await loadOffer(userId,offerId,{mode:'terms',isCurrent:current}),{id:offerId,terms:true});
          else loaded={id:null,sourceId:null,role,version:null,prepared:false,data:{userType:role}};
        }
        if(!nextRecovered&&mode!=='edit'&&defaults)loaded={...loaded,profileDefaults:copy(defaults)};
        current();source=loaded;recoveredId=nextRecovered;return snapshot();
      }).finally(()=>{opening=null;});return opening;
    },
    getSnapshot:snapshot,
    save({data}){
      let captured;try{captured=copy(data);}catch{return Promise.reject(fail('Check this draft before saving.','invalid_draft'));}
      return operation(async current=>{
        if(!source)throw fail('Wait for this offer to load before saving.','invalid_draft');
        if(source.prepared)throw fail('This offer already has a prepared packet. Open its saved documents instead.','offer_prepared');
        if(recoveredId)throw fail('Open and confirm the recovered draft before saving changes.','draft_recovery_pending');
        const result=source.id?await saveOffer(userId,{data:captured,offerId:source.id,expectedLastUpdated:source.version},{isCurrent:current}):await recovery.save({userId,data:captured,isCurrent:current});
        current();if(!UUID.test(result?.id||'')||source.id&&result.id!==source.id||typeof result.last_updated!=='string'||!result.last_updated)throw fail('The draft save could not be confirmed. Your entries are still here.','draft_save_unconfirmed');
        source={...source,id:result.id,version:result.last_updated,data:captured};
        return copy(result);
      });
    },
    // UI calls this after mounting the recovered offer, never on a background
    // lookup alone. Failure keeps the saved reference and the edit lock.
    acknowledgeRecovery(){
      return operation(async current=>{
        if(!source||!recoveredId)return {acknowledged:false};
        await recovery.acknowledge({userId,requestId:recoveredId,isCurrent:current});current();recoveredId=null;return {acknowledged:true};
      });
    },
    dispose(){alive=false;source=null;recoveredId=null;}
  };
}
