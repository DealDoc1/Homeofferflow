// One invoice-only cache. Contexts protect a newer viewer from obsolete cleanup.
export function createBillingInvoiceDocuments({preview}){
 if(!preview?.open||!preview?.clear)throw TypeError('A private invoice PDF adapter is required.');
 let owner=null,pending=null,cleanup=Promise.resolve(true);
 const clear=()=>{cleanup=cleanup.catch(()=>false).then(async()=>{try{return await preview.clear()===true;}catch{return false;}});return cleanup;};
 return Object.freeze({
  async open({context,action='preview',load,isCurrent=()=>true}){
   if(!context||typeof context!=='object'||!['preview','print','share'].includes(action)||typeof load!=='function'||typeof isCurrent!=='function')throw Error('Choose an invoice PDF action.');
   if(pending)throw Error('Another invoice PDF action is still finishing.');
   const attempt={context,controller:new AbortController()};owner=attempt;
   const current=()=>owner===attempt&&isCurrent();
   const work=(async()=>{
    let bytes;
    try{
     if(!await cleanup||!current())throw Error('Invoice context unavailable.');
     bytes=await load(current,attempt.controller.signal);if(!current())throw Error('Invoice context changed.');
     const result=await preview.open({bytes,action,isCurrent:current,title:'Paid invoice PDF'});
     if(!current()||(action==='preview'?result?.opened!==true:result?.dialogOpened!==true||result.action!==action))throw Error('Invoice output unconfirmed.');
     return action==='preview'?{opened:true}:{dialogOpened:true,action};
    }catch{if(owner===attempt){attempt.controller.abort();owner=null;await clear();}throw Error('The invoice action could not be confirmed. Check the device dialog before trying again.');}
    finally{bytes?.fill?.(0);}
   })();
   pending=work;try{return await work;}finally{if(pending===work)pending=null;}
  },
  clear(context){if(owner?.context!==context)return Promise.resolve(true);owner.controller.abort();owner=null;return clear();},
  clearAll(){owner?.controller.abort();owner=null;return clear();}
 });
}
