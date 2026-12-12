(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.hofContractReviewUpload=api;
})(typeof window==='object'?window:null,function(){
  'use strict';
  const DIRECT_MAX=3*1024*1024,MAX_BYTES=20*1024*1024,ENDPOINT='/api/ai-offer-review?mode=contract-review';
  const UUID=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
  const valid=value=>typeof value==='string'&&UUID.test(value)&&value!=='00000000-0000-0000-0000-000000000000';
  const failure=()=>Object.assign(new Error('The larger contract upload or review could not be confirmed. No automatic retry was sent.'),{code:'contract_upload_unconfirmed'});
  function limits(value){return value?.contractUploadVersion===1&&value.maxPdfBytes===MAX_BYTES&&value.directMaxPdfBytes===DIRECT_MAX&&value.maxPdfPages===100?{maxBytes:MAX_BYTES,maxPages:100}:{maxBytes:DIRECT_MAX,maxPages:100};}
  function untilAbort(work,signal){
    if(signal?.aborted)return Promise.reject(failure());
    return new Promise((resolve,reject)=>{
      const abort=()=>reject(failure());signal?.addEventListener('abort',abort,{once:true});
      Promise.resolve(work).then(resolve,reject).finally(()=>signal?.removeEventListener('abort',abort));
    });
  }
  async function review({file,userId,client,capability,consent=false,headers,isCurrent,signal,fetchImpl=fetch,cryptoImpl=globalThis.crypto}){
    if(limits(capability).maxBytes!==MAX_BYTES||consent!==true||!valid(userId)||typeof isCurrent!=='function'||!client?.storage?.from||!cryptoImpl?.subtle?.digest||typeof headers?.Authorization!=='string'||!headers.Authorization.startsWith('Bearer ')||!file?.arrayBuffer||!Number.isSafeInteger(file.size)||file.size<5||file.size>MAX_BYTES)throw failure();
    const check=()=>{if(signal?.aborted||!isCurrent())throw failure();};
    const authHeaders={Authorization:headers.Authorization,'Content-Type':'application/json','X-HOF-Contract-Consent':'true'};
    if(headers['X-HOF-Contract-Term-Review']==='1')authHeaders['X-HOF-Contract-Term-Review']='1';
    const json=(body,options={})=>fetchImpl(ENDPOINT,{method:'POST',credentials:'omit',redirect:'error',cache:'no-store',headers:authHeaders,signal,...options,body:JSON.stringify({contractUploadVersion:1,...body})});
    let bytes,hash,uploadId,reviewAttempted=false;
    try{
      check();
      const reading=Promise.resolve(file.arrayBuffer()).then(value=>{
        if(signal?.aborted||!isCurrent()){new Uint8Array(value).fill(0);throw failure();}
        return value;
      });
      bytes=new Uint8Array(await untilAbort(reading,signal));check();
      if(bytes.length!==file.size||![37,80,68,70,45].every((v,i)=>bytes[i]===v))throw failure();
      hash=new Uint8Array(await untilAbort(cryptoImpl.subtle.digest('SHA-256',bytes),signal));check();
      if(hash.length!==32){hash.fill(0);throw failure();}
      const sha256=Array.from(hash,b=>b.toString(16).padStart(2,'0')).join('');hash.fill(0);bytes.fill(0);bytes=null;
      const prepared=await json({action:'prepare_upload',byteSize:file.size,sha256});check();
      if(!prepared.ok)throw failure();const receipt=await prepared.json();check();
      if(receipt?.contractUploadVersion!==1||receipt.maxPdfBytes!==MAX_BYTES||!valid(receipt.uploadId))throw failure();
      uploadId=receipt.uploadId;
      const upload=receipt.upload;
      if(upload?.bucket!=='contract-review-uploads'||upload.path!==`${userId}/${uploadId}.pdf`||typeof upload.token!=='string'||!upload.token||upload.token.length>8192)throw failure();
      const storage=client.storage.from(upload.bucket);check();
      const result=await untilAbort((async()=>{check();return storage.uploadToSignedUrl(upload.path,upload.token,file,{contentType:'application/pdf',upsert:false});})(),signal);check();
      if(!result||result.error)throw failure();
      reviewAttempted=true;
      const response=await json({action:'review_upload',uploadId});check();return response;
    }catch{const error=failure();error.reviewAttempted=reviewAttempted;throw error;}
    finally{
      bytes?.fill(0);hash?.fill(0);
      // A cancelled/unconfirmed transfer never triggers review. Close a known
      // pending reference when this account is still active; daily server
      // cleanup also covers lost replies, closed browsers and late transfers.
      if(uploadId&&!reviewAttempted&&!signal?.aborted&&isCurrent()){
        const cleanup=new AbortController(),timer=setTimeout(()=>cleanup.abort(),5000);
        try{await json({action:'discard_upload',uploadId},{signal:cleanup.signal});}catch{}finally{clearTimeout(timer);}
      }
    }
  }
  return Object.freeze({limits,review});
});
