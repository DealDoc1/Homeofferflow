export const LARGE_CONTRACT_PDF_MAX_BYTES=20*1024*1024;
const UUID=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const valid=value=>typeof value==='string'&&UUID.test(value)&&!/^0{8}-0{4}-0{4}-0{4}-0{12}$/.test(value);
export const largeContractCapability=value=>value?.available===true&&value.contractUploadVersion===1&&value.maxPdfBytes===LARGE_CONTRACT_PDF_MAX_BYTES&&value.directMaxPdfBytes===3*1024*1024&&value.maxPdfPages===100;
const failure=()=>Object.assign(Error('The PDF could not be uploaded or verified. No AI review was requested. Choose the PDF again to retry.'),{code:'contract_upload_unconfirmed'});
function abortable(work,signal){
 if(signal.aborted)return Promise.reject(failure());
 return new Promise((resolve,reject)=>{const abort=()=>reject(failure());signal.addEventListener('abort',abort,{once:true});Promise.resolve(work).then(resolve,reject).finally(()=>signal.removeEventListener('abort',abort));});
}
export async function uploadNativeContract({bytes,userId,client,digest,sendJson,check,signal}){
 if(!valid(userId)||!(bytes instanceof Uint8Array)||bytes.length<5||bytes.length>LARGE_CONTRACT_PDF_MAX_BYTES||typeof digest!=='function'||typeof client?.storage?.from!=='function')throw failure();
 let owned=bytes.slice(),uploadId,hash,uploadWork=null,reviewAttempted=false;
 const erase=()=>{owned?.fill(0);owned=null;hash?.fill(0);hash=null;};
 try{
  check();hash=new Uint8Array(await abortable(digest(owned),signal));check();if(hash.length!==32)throw failure();
  const sha256=Array.from(hash,b=>b.toString(16).padStart(2,'0')).join('');hash.fill(0);hash=null;
  const receipt=await abortable(sendJson({action:'prepare_upload',byteSize:owned.length,sha256}),signal);check();
  if(receipt?.contractUploadVersion!==1||receipt.maxPdfBytes!==LARGE_CONTRACT_PDF_MAX_BYTES||!valid(receipt.uploadId))throw failure();
  uploadId=receipt.uploadId;const upload=receipt.upload;
  if(upload?.bucket!=='contract-review-uploads'||upload.path!==`${userId}/${uploadId}.pdf`||typeof upload.token!=='string'||!upload.token||upload.token.length>8192)throw failure();
  const storage=client.storage.from(upload.bucket);check();
  // React Native's SDK accepts the original ArrayBuffer, without a Blob polyfill.
  // Keep this copy alive until noncancellable SDK I/O actually settles.
  uploadWork=Promise.resolve(storage.uploadToSignedUrl(upload.path,upload.token,owned.buffer,{contentType:'application/pdf',upsert:false}));
  const result=await abortable(uploadWork,signal);check();if(!result||result.error)throw failure();
  reviewAttempted=true;
  const value=await abortable(sendJson({action:'review_upload',uploadId}),signal);check();return value;
 }catch(cause){
  if(['account_changed','session_expired'].includes(cause?.code))throw cause;
  const error=reviewAttempted?Object.assign(Error('The review could not be confirmed. It may have used a review allowance. No automatic retry was sent.'),{code:'contract_review_unconfirmed'}):failure();
  error.reviewAttempted=reviewAttempted;throw error;
 }finally{
  if(uploadWork)uploadWork.then(erase,erase);else erase();
  // Server cleanup covers lost preparation replies, cancelled requests and
  // late uploads. Never issue another model request or retry a stored UUID.
 }
}
