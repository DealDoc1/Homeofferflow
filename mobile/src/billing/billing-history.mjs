const clone=value=>JSON.parse(JSON.stringify(value));
const blank=()=>({expanded:false,busy:false,invoices:[],hasMore:false,nextCursor:null,hasBillingProfile:null,error:'',documentMessage:'',loaded:false});
export function createBillingHistory({load,openPdf=null,clearPdf=null,isCurrent=()=>true}){
 let active=true,state=blank(),epoch=0,pending=null;const listeners=new Set(),documentContext={};
 const current=()=>active&&isCurrent(),snapshot=()=>clone(current()?state:blank());
 const emit=patch=>{if(!current())return;state={...state,...patch};for(const listener of listeners)listener(snapshot());};
 async function run(older=false){
  if(!current()||pending||older&&(!state.expanded||!state.hasMore))return false;
  const attempt={epoch:++epoch},cursor=older?state.nextCursor:null;pending=attempt;
  emit({expanded:true,busy:true,error:'',documentMessage:''});
  const owned=()=>current()&&pending===attempt&&attempt.epoch===epoch;
  try{
   const page=await load({cursor,isCurrent:owned});if(!owned())return false;
   if(older){const seen=new Set(state.invoices.map(row=>row.invoiceId));if(page.invoices.some(row=>seen.has(row.invoiceId)))throw Error('Invoice history changed.');}
   emit({...page,invoices:older?[...state.invoices,...page.invoices]:page.invoices,loaded:true});return true;
  }catch(error){if(owned())emit({error:error?.code==='billing_history_server_version'?'Paid invoice history is not available in this app version yet.':older?'Older invoices could not be checked. Loaded invoices are unchanged. Try again or refresh the history.':state.loaded?'Invoice history could not be refreshed. Showing the last loaded invoices.':'Paid invoice history could not be checked. Try again.'});return false;}
  finally{if(owned()){pending=null;emit({busy:false});}}
 }
 const cleanDocument=()=>{
  if(typeof clearPdf!=='function')return;
  const warn=()=>{if(current())emit({error:'The private invoice copy could not be cleared. Sign out and retry.'});};
  try{Promise.resolve(clearPdf({context:documentContext})).then(ok=>{if(ok!==true)warn();}).catch(warn);}catch{warn();}
 };
 async function output(invoiceId,detailsHash,action){
  if(!current()||pending||typeof openPdf!=='function'||!['preview','print','share'].includes(action))return false;
  const invoice=state.invoices.find(row=>row.invoiceId===invoiceId&&row.detailsHash===detailsHash&&row.pdfAvailable===true);
  if(!state.expanded||!invoice)return false;
  const attempt={epoch:++epoch};pending=attempt;const owned=()=>current()&&pending===attempt&&attempt.epoch===epoch;
  emit({busy:true,error:'',documentMessage:''});
  try{
   const result=await openPdf({invoice:clone(invoice),action,context:documentContext,isCurrent:owned});if(!owned())return false;
   if(action==='preview'?result?.opened!==true:result?.dialogOpened!==true||result.action!==action)throw Error('Unconfirmed output.');
   emit({documentMessage:action==='preview'?'Original invoice PDF opened.':action==='print'?'Print dialog opened. Confirm the result on your device.':'Sharing options opened. Confirm saving or sending in the app you choose.'});return true;
  }catch{if(owned())emit({error:'The invoice action could not be confirmed. Check the device dialog before trying again.'});return false;}
  finally{if(owned()){pending=null;emit({busy:false});}}
 }
 return Object.freeze({isCurrent:current,getSnapshot:snapshot,subscribe(fn){listeners.add(fn);return()=>listeners.delete(fn);},open:()=>run(),refresh:()=>run(),older:()=>run(true),output,
  hide(){if(!current())return;epoch++;pending=null;emit(blank());cleanDocument();},
  dispose(){active=false;cleanDocument();epoch++;pending=null;state=blank();listeners.clear();}});
}
// Presentation uses Stripe charge units, including the two-decimal ISK/UGX
// compatibility rule. Exact string arithmetic preserves every minor unit.
const zeroDecimal=new Set(['bif','clp','djf','gnf','jpy','kmf','krw','mga','pyg','rwf','vnd','vuv','xaf','xof','xpf']);
export function formatInvoiceAmount(amount,currency){
 if(!Number.isSafeInteger(amount)||amount<0||typeof currency!=='string'||!/^[a-z]{3}$/.test(currency)||currency.length!==3)throw Error('Invoice amount unavailable.');
 const digits=zeroDecimal.has(currency)?0:2,raw=String(amount).padStart(digits+1,'0');
 const integer=(digits?raw.slice(0,-digits):raw).replace(/\B(?=(\d{3})+(?!\d))/g,',');
 return currency.toUpperCase()+' '+integer+(digits?'.'+raw.slice(-digits):'');
}
export function formatInvoiceDate(value){return new Date(value).toLocaleDateString('en-US',{year:'numeric',month:'short',day:'numeric',timeZone:'UTC'})+' (UTC)';}
