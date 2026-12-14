import {WEB_ATTACHMENT_LIMITS as limits} from './web-offer-rules.generated.mjs';
import {accountChangedError} from '../auth/session-recovery-fetch.mjs';
let busy=false;
const dirtyFiles=new Set();
const failure=message=>Object.assign(new Error(message),{customerSafe:true});
async function clean(files){let failed=false;for(const file of files){try{if(file.exists)await file.delete();dirtyFiles.delete(file);}catch{failed=true;}}if(failed)throw failure('The temporary PDF copy could not be cleared. Try again before choosing another file.');}
function safeUri(uri,directory){
  const root=new URL(directory.endsWith('/')?directory:directory+'/'),url=new URL(uri);
  if(root.protocol!=='file:'||url.protocol!=='file:'||url.host!==root.host||url.username||url.password||url.search||url.hash||!url.pathname.startsWith(root.pathname)||url.pathname===root.pathname||/%(?:2f|5c|00)/i.test(url.pathname)||/[\\\x00-\x1f\x7f]/.test(decodeURIComponent(url.pathname)))throw failure('Choose a PDF from the document picker.');
  return url.toString();
}
export function createOfferDocumentPicker({DocumentPicker,File,Directory,Paths,timeoutMs=60_000}){
  if(!DocumentPicker?.getDocumentAsync||!File||!Directory||!Paths?.cache||!Number.isFinite(timeoutMs)||timeoutMs<=0)throw new TypeError('Native PDF picker adapters are required.');
  return {
    choose({fieldId,isCurrent=()=>true}){
      if(!['uploadedDisclosureDocs','leadDisclosureUpload'].includes(fieldId))return Promise.reject(failure('Choose a supported document field.'));
      if(busy)return Promise.reject(failure('Another document picker is still open. Finish it before choosing more PDFs.'));
      busy=true;let active=true,timer;
      const check=()=>{if(!isCurrent())throw accountChangedError();if(!active)throw failure('The PDF selection could not be completed. Choose the files again.');};
      const work=(async()=>{
        const files=[],buffers=[];let completed=false;
        try{
          await clean([...dirtyFiles]);check();
          const result=await DocumentPicker.getDocumentAsync({type:'application/pdf',multiple:fieldId==='uploadedDisclosureDocs',copyToCacheDirectory:true});
          const assets=Array.isArray(result?.assets)?result.assets:[],directory=new Directory(Paths.cache,'DocumentPicker').uri,seen=new Set();let invalid=false;
          for(const asset of assets){try{const uri=safeUri(asset?.uri,directory);if(seen.has(uri)){invalid=true;continue;}seen.add(uri);const file=new File(uri);files.push({file,asset});dirtyFiles.add(file);}catch{invalid=true;}}
          check();if(result?.canceled){completed=true;return null;}
          if(invalid||!files.length||files.length>limits.maxFiles||fieldId==='leadDisclosureUpload'&&files.length!==1)throw failure('Choose up to five PDFs from the document picker.');
          const selections=[];let total=0;
          for(const {file,asset}of files){
            check();if(!file.exists||!Number.isInteger(file.size)||file.size<5||file.size>limits.maxFileBytes)throw failure('Choose a readable PDF up to 2 MB.');
            total+=file.size;if(total>limits.maxTotalBytes)throw failure('Keep uploaded PDFs under 2.5 MB combined.');
            const bytes=await file.bytes();buffers.push(bytes);check();
            if(!(bytes instanceof Uint8Array)||bytes.length!==file.size||bytes.length>limits.maxFileBytes||![37,80,68,70,45].every((byte,index)=>bytes[index]===byte))throw failure('Choose a readable PDF up to 2 MB.');
            selections.push({name:asset.name,mimeType:asset.mimeType||'application/pdf',bytes});
          }
          check();completed=true;return selections;
        }catch(error){if(error?.customerSafe||error?.code==='account_changed')throw error;throw failure('The PDFs could not be read. Choose the original files and try again.');}
        finally{
          try{await clean(files.map(item=>item.file));if(completed)check();}catch(error){completed=false;throw error;}
          finally{if(!completed)for(const bytes of buffers)if(bytes instanceof Uint8Array)bytes.fill(0);}
        }
      })();
      const result=Promise.race([work,new Promise((_,reject)=>{timer=setTimeout(()=>{active=false;reject(failure('The PDF selection took too long. Finish the open picker, then try again.'));},timeoutMs);})]).finally(()=>{active=false;clearTimeout(timer);});
      // Native dialogs and file reads cannot always be cancelled. Keep their
      // lock until late results have been cleaned, even after a UI deadline.
      work.finally(()=>{busy=false;}).catch(()=>{});return result;
    }
  };
}
