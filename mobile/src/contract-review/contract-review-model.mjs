import {CONTRACT_PDF_MAX_BYTES,validateContractPdf} from './contract-review-api.mjs';
import {CONTRACT_TERM_FIELDS,confirmedContractRequest} from './contract-offer-terms.mjs';
export function createContractReviewModel({userId,isCurrent,request,scoreRequest=null,choosePdf,previewPdf}) {
  let active=true,busy=false,selection=null,controller=null,attempted=false,scoreController=null,scoreEpoch=0,scoring=false;
  const initial=()=>({phase:'idle',busy:false,consent:false,fileName:'',review:null,error:'',maxPdfBytes:CONTRACT_PDF_MAX_BYTES,termReviewVersion:null,terms:{},asOf:'',confirmed:false,strength:null,scoreError:''});
  let state=initial();const listeners=new Set();
  const current=()=>active&&isCurrent();
  const snapshot=()=>!current()?{...initial(),phase:'closed'}:JSON.parse(JSON.stringify(state));
  const emit=patch=>{if(!current())return;state={...state,...patch,busy:busy||scoring};for(const fn of listeners)fn(snapshot());};
  const invalidate=()=>{scoreEpoch++;scoreController?.abort();scoreController=null;scoring=false;};
  const run=async(fn)=>{if(!current()||busy||scoring)return false;busy=true;controller=new AbortController();emit({error:state.phase==='unconfirmed'?state.error:''});try{await fn(controller.signal);return current();}catch(error){emit({error:error.message||'The review could not finish.',...(state.phase==='reviewing'?{phase:'unconfirmed'}:{})});return false;}finally{busy=false;controller=null;emit({});}};
  return Object.freeze({isCurrent:current,getSnapshot:snapshot,subscribe(fn){listeners.add(fn);return()=>listeners.delete(fn);},
    load(){return run(async signal=>{const capability=await request({userId,isCurrent:current,signal});emit({phase:'ready',termReviewVersion:capability?.contractTermReviewVersion===1&&typeof scoreRequest==='function'?1:null,maxPdfBytes:capability?.contractUploadVersion===1&&capability.maxPdfBytes===20*1024*1024&&capability.maxPdfPages===100?20*1024*1024:CONTRACT_PDF_MAX_BYTES});});},
    choose(){if(state.phase==='idle')return Promise.resolve(false);return run(async()=>{let picked;try{picked=await choosePdf(current,{maxBytes:state.maxPdfBytes});if(!current()||!picked)return;const bytes=validateContractPdf(picked.bytes,{maxBytes:state.maxPdfBytes}).slice();selection?.bytes.fill(0);selection={bytes};attempted=false;invalidate();emit({phase:'ready',error:'',fileName:typeof picked.name==='string'?picked.name.slice(0,180):'Selected contract.pdf',consent:false,review:null,terms:{},asOf:'',confirmed:false,strength:null,scoreError:''});}finally{picked?.bytes?.fill?.(0);}});},
    consent(value){if(current()&&!busy&&!scoring&&!attempted)emit({consent:value===true});},
    submit(){if(!selection||!state.consent||attempted||state.phase!=='ready')return Promise.resolve(false);return run(async signal=>{attempted=true;emit({phase:'reviewing'});const review=await request({userId,isCurrent:current,bytes:selection.bytes,consent:true,signal,...(state.termReviewVersion===1?{termReviewVersion:1}:{})});const now=new Date(),asOf=`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;emit({phase:'reviewed',review,...(review.termReview?{terms:Object.fromEntries(review.termReview.candidates.map(row=>[row.key,row.value])),asOf}: {})});});},
    setTerm(key,value){if(!current()||busy||!state.review?.termReview||!CONTRACT_TERM_FIELDS.some(f=>f[0]===key)||typeof value!=='string'||value.length>64)return false;invalidate();emit({terms:{...state.terms,[key]:value},confirmed:false,strength:null,scoreError:''});return true;},
    setAsOf(value){if(!current()||busy||!state.review?.termReview||typeof value!=='string'||value.length>10)return false;invalidate();emit({asOf:value,confirmed:false,strength:null,scoreError:''});return true;},
    confirm(value){if(!current()||busy||!state.review?.termReview)return false;invalidate();emit({confirmed:value===true,strength:null,scoreError:''});return true;},
    async score(){
      if(!current()||busy||scoring||!state.review?.termReview||typeof scoreRequest!=='function'||!state.confirmed)return false;
      try{confirmedContractRequest(state.review.termReview,state.terms,state.asOf,state.confirmed);}catch(error){emit({scoreError:error.message,strength:null});return false;}
      invalidate();const revision=scoreEpoch;scoreController=new AbortController();const signal=scoreController.signal;scoring=true;emit({strength:null,scoreError:''});
      try{const strength=await scoreRequest({userId,isCurrent:()=>current()&&scoreEpoch===revision,proof:state.review.termReview,terms:{...state.terms},asOf:state.asOf,confirmed:true,signal});if(!current()||revision!==scoreEpoch)return false;emit({strength:strength.ready?strength:null,scoreError:strength.ready?'':'Some terms still need verification. No strength score was calculated.'});return strength.ready===true;}
      catch(error){if(current()&&revision===scoreEpoch)emit({strength:null,scoreError:error.message||'Strength could not be confirmed. No automatic retry was sent.'});return false;}
      finally{if(revision===scoreEpoch){scoring=false;scoreController=null;emit({});}}
    },
    preview(){if(!selection)return Promise.resolve(false);return run(async()=>{const copy=selection.bytes.slice();try{return await previewPdf(copy,current,{maxBytes:state.maxPdfBytes});}finally{copy.fill(0);}});},
    dispose(){active=false;controller?.abort();invalidate();selection?.bytes.fill(0);selection=null;state={...initial(),phase:'closed'};listeners.clear();}
  });
}
