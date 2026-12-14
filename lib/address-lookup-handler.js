const {createHmac}=require('node:crypto');
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PLACE=/^[A-Za-z0-9_-]{1,512}$/;
const UNAVAILABLE={error:'Address suggestions are unavailable. You can still enter the complete address.',code:'address_lookup_unavailable'};
function createHandler({enabled=process.env.HOF_GOOGLE_PLACES_ENABLED==='true',googleKey=process.env.HOF_GOOGLE_PLACES_SERVER_KEY||'',supabaseUrl=process.env.SUPABASE_URL||process.env.NEXT_PUBLIC_SUPABASE_URL||'',supabaseKey=process.env.SUPABASE_ANON_KEY||process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY||process.env.SUPABASE_SERVICE_ROLE_KEY||'',fetchImpl=globalThis.fetch,timeoutMs=10_000,now=Date.now}={}){
  if(!Number.isFinite(timeoutMs)||timeoutMs<=0)throw new TypeError('A positive address timeout is required.');
  // Best-effort per-instance abuse guard only. Google project quotas must be
  // verified before enablement; this is not a global spend cap on serverless.
  const windows=new Map();
  return async(req,res)=>{
    res.setHeader?.('Cache-Control','private, no-store');
    let terminal=false;
    const send=(status,value)=>{if(terminal)return;terminal=true;return res.status(status).json(value);};
    if(req.method!=='POST')return send(405,{error:'Method not allowed'});
    let body;
    try{if(Number(req.headers?.['content-length']||0)>4096)throw Error();body=typeof req.body==='string'?JSON.parse(req.body):req.body;if(!body||typeof body!=='object'||Array.isArray(body)||Buffer.byteLength(JSON.stringify(body))>4096||Object.keys(body).some(key=>!['operation','input','placeId','sessionToken'].includes(key)))throw Error();}catch{return send(400,{error:'Check the address search request.',code:'invalid_address_request'});}
    const operation=body.operation;
    if(!['capabilities','suggest','details'].includes(operation)||operation!=='capabilities'&&!UUID.test(body.sessionToken||'')||operation==='suggest'&&(typeof body.input!=='string'||body.input.trim().length<3||body.input.length>250||/[\x00-\x1f\x7f]/.test(body.input))||operation==='details'&&!PLACE.test(body.placeId||''))return send(400,{error:'Check the address search request.',code:'invalid_address_request'});
    const token=String(req.headers?.authorization||'').match(/^Bearer ([^\s]{1,8192})$/i)?.[1];
    if(!token)return send(401,{error:'Sign in again to search addresses.',code:'session_expired'});
    let base;try{base=new URL(supabaseUrl);if(base.protocol!=='https:'||base.username||base.password||base.pathname!=='/'||base.search||base.hash)throw Error();}catch{return send(503,UNAVAILABLE);}
    if(!supabaseKey)return send(503,UNAVAILABLE);
    const controller=new AbortController();let timer;
    const work=(async()=>{
      const auth=await fetchImpl(`${base.origin}/auth/v1/user`,{headers:{apikey:supabaseKey,Authorization:`Bearer ${token}`},signal:controller.signal,redirect:'error'});
      if(auth.status===401||auth.status===403)return send(401,{error:'Sign in again to search addresses.',code:'session_expired'});
      if(!auth.ok)return send(503,UNAVAILABLE);
      const user=await auth.json();if(controller.signal.aborted)throw Error();if(!UUID.test(user?.id||''))return send(401,{error:'Sign in again to search addresses.',code:'session_expired'});
      const available=enabled===true&&typeof googleKey==='string'&&!!googleKey.trim();
      if(operation==='capabilities')return send(200,{ok:true,enabled:available});
      if(!available)return send(503,UNAVAILABLE);
      const current=now(),window=windows.get(user.id);if(!window||current-window.start>=60_000){if(windows.size>=2048)for(const [key,value]of windows)if(current-value.start>=60_000)windows.delete(key);if(windows.size>=2048&&!windows.has(user.id))return send(429,{error:'Address search is busy. Wait a moment and try again.',code:'address_lookup_limited'});windows.set(user.id,{start:current,count:1});}else{if(window.count>=30)return send(429,{error:'Address search is busy. Wait a moment and try again.',code:'address_lookup_limited'});window.count++;}
      const sessionToken=createHmac('sha256',googleKey).update(user.id+'|'+body.sessionToken).digest('base64url').slice(0,36);
      const url=operation==='suggest'?'https://places.googleapis.com/v1/places:autocomplete':`https://places.googleapis.com/v1/places/${encodeURIComponent(body.placeId)}?`+new URLSearchParams({sessionToken,languageCode:'en',regionCode:'US'});
      const response=await fetchImpl(url,{method:operation==='suggest'?'POST':'GET',headers:{'X-Goog-Api-Key':googleKey,'X-Goog-FieldMask':operation==='suggest'?'suggestions.placePrediction.placeId,suggestions.placePrediction.text.text':'id,formattedAddress,addressComponents',...(operation==='suggest'?{'Content-Type':'application/json'}:{})},...(operation==='suggest'?{body:JSON.stringify({input:body.input.trim(),sessionToken,includedRegionCodes:['us'],includeQueryPredictions:false,languageCode:'en',regionCode:'us'})}:{}),signal:controller.signal,redirect:'error'});
      if(!response.ok)return send(response.status===429?429:502,UNAVAILABLE);
      const text=await response.text();if(controller.signal.aborted||Buffer.byteLength(text)>256*1024)throw Error();const value=JSON.parse(text);
      if(operation==='suggest'){
        if(value.suggestions!==undefined&&!Array.isArray(value.suggestions))throw Error();
        const suggestions=(value.suggestions||[]).slice(0,5).map(item=>item.placePrediction).filter(item=>PLACE.test(item?.placeId||'')&&typeof item?.text?.text==='string'&&item.text.text.length>0&&item.text.text.length<=1200).map(item=>({placeId:item.placeId,label:item.text.text}));
        return send(200,{ok:true,suggestions});
      }
      if(value.id!==body.placeId||typeof value.formattedAddress!=='string'||!value.formattedAddress||value.formattedAddress.length>1200||!Array.isArray(value.addressComponents)||value.addressComponents.length>50)throw Error();
      const components=value.addressComponents.map(part=>{if(typeof part.longText!=='string'||part.longText.length>500||part.shortText!==undefined&&(typeof part.shortText!=='string'||part.shortText.length>500)||!Array.isArray(part.types)||part.types.length>20||part.types.some(type=>typeof type!=='string'||type.length>100))throw Error();return {long_name:part.longText,short_name:part.shortText||part.longText,types:part.types};});
      return send(200,{ok:true,placeId:value.id,formattedAddress:value.formattedAddress,components});
    })();
    // send is single-use: late provider/auth completions cannot emit twice.
    try{return await Promise.race([work,new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(Error('timeout'));},timeoutMs);})]);}
    catch{return send(controller.signal.aborted?504:502,UNAVAILABLE);}
    finally{clearTimeout(timer);}
  };
}
module.exports=createHandler();module.exports.createHandler=createHandler;
