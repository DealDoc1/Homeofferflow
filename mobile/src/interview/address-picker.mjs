const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MANUAL='Address suggestions are unavailable. You can still enter the complete address.';
// One instance per address field and account epoch. Predictions live only in
// memory while this field is active; no logging, persistence or provider key.
export function createAddressPicker({available,suggest,details,createSessionToken,onChange,onSelect,isCurrent=()=>true,debounceMs=300}){
  if([available,suggest,details,createSessionToken,onChange,onSelect,isCurrent].some(fn=>typeof fn!=='function')||!Number.isFinite(debounceMs)||debounceMs<0)throw new TypeError('Address lookup adapters are required.');
  let alive=true,revision=0,timer,controller,sessionToken=null,capability,selection=null;
  let state={query:'',status:'idle',suggestions:[],message:''};
  const current=epoch=>alive&&isCurrent()&&revision===epoch;
  const publish=patch=>{if(!alive||!isCurrent())return;state={...state,...patch};onChange({...state,suggestions:state.suggestions.map(item=>({...item}))});};
  const invalidate=()=>{revision++;clearTimeout(timer);controller?.abort();controller=null;selection=null;};
  const allowed=()=>{
    if(!capability)capability=Promise.resolve().then(()=>available({isCurrent:()=>alive&&isCurrent()})).then(value=>value===true,error=>{capability=null;throw error;});
    return capability;
  };
  function update(query){
    invalidate();const epoch=revision;
    publish({query:String(query??''),status:'idle',suggestions:[],message:''});
    if(!alive||!isCurrent()||typeof query!=='string'||query.trim().length<3||query.length>250||/[\x00-\x1f\x7f]/.test(query)){sessionToken=null;return;}
    publish({status:'waiting'});
    timer=setTimeout(async()=>{
      try{
        if(!current(epoch))return;
        publish({status:'loading'});
        if(!await allowed()){if(current(epoch))publish({status:'unavailable',message:MANUAL});return;}
        if(!current(epoch))return;
        if(!sessionToken){sessionToken=createSessionToken();if(!UUID.test(sessionToken||''))throw Error();}
        controller=new AbortController();const signal=controller.signal;
        const predictions=await suggest(query.trim(),sessionToken,{signal,isCurrent:()=>current(epoch)});
        if(!current(epoch)||signal.aborted)return;
        if(!Array.isArray(predictions)||predictions.some(item=>typeof item?.placeId!=='string'||!item.placeId||typeof item.label!=='string'||!item.label))throw Error();
        const unique=[...new Map(predictions.slice(0,5).map(item=>[item.placeId,{placeId:item.placeId,label:item.label}])).values()].slice(0,5);
        publish({status:'ready',suggestions:unique,message:unique.length?'':'No suggestions found. You can enter the complete address.'});
      }catch{if(current(epoch))publish({status:'error',suggestions:[],message:MANUAL});}
    },debounceMs);
  }
  return {
    update,
    retry(){capability=null;update(state.query);},
    async select(placeId){
      const prediction=state.suggestions.find(item=>item.placeId===placeId);
      if(!alive||!isCurrent()||selection||state.status!=='ready'||!prediction||!sessionToken)return false;
      const epoch=revision,request={},token=sessionToken;sessionToken=null;selection=request;controller?.abort();controller=new AbortController();const signal=controller.signal;
      publish({status:'selecting',suggestions:[],message:'Loading the selected address…'});
      try{
        const result=await details(placeId,token,{signal,isCurrent:()=>current(epoch)});
        if(!current(epoch)||signal.aborted)return false;
        if(result?.placeId!==placeId||typeof result.formattedAddress!=='string'||!result.formattedAddress||!Array.isArray(result.components))throw Error();
        // Selection applies synchronously, before any changed-field rendering.
        onSelect(result);if(!current(epoch))return false;
        publish({status:'selected',query:result.formattedAddress,suggestions:[],message:'Address selected. Review the address details before continuing.'});return true;
      }catch{if(current(epoch))publish({status:'error',suggestions:[],message:MANUAL});return false;}
      finally{if(selection===request)selection=null;}
    },
    cancel(){invalidate();sessionToken=null;publish({status:'idle',suggestions:[],message:''});},
    dispose(){alive=false;invalidate();sessionToken=null;state={query:'',status:'idle',suggestions:[],message:''};},
    getState:()=>({...state,suggestions:state.suggestions.map(item=>({...item}))})
  };
}
