import {createWebOfferRules,WEB_ATTACHMENT_LIMITS as limits,WEB_ATTACHMENT_TYPES as types} from './web-offer-rules.generated.mjs';
const {suggestedUploadedDisclosureType}=createWebOfferRules({});
const error=(message,code='invalid_attachment')=>Object.assign(new Error(message),{code,customerSafe:true});
const validName=name=>typeof name==='string'&&!!name.trim()&&name.length<=180&&!/[\\/\x00-\x1f\x7f]/.test(name);
const pdf=bytes=>bytes instanceof Uint8Array&&bytes.length>=5&&[37,80,68,70,45].every((byte,index)=>bytes[index]===byte);
const isIabs=name=>/(^|[^a-z])iabs(?=$|[^a-z])/i.test(name.replace(/[._-]+/g,' '));
const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
function encode(bytes){
  const chunks=[];
  for(let start=0;start<bytes.length;start+=24_576){let chunk='';const end=Math.min(start+24_576,bytes.length);for(let i=start;i<end;i+=3){const a=bytes[i],b=bytes[i+1],c=bytes[i+2];chunk+=alphabet[a>>2]+alphabet[((a&3)<<4)|((b??0)>>4)]+(i+1<bytes.length?alphabet[((b&15)<<2)|((c??0)>>6)]:'=')+(i+2<bytes.length?alphabet[c&63]:'=');}chunks.push(chunk);}return chunks.join('');
}
export function createOfferAttachments({savedNames=[],routeIabsToProfile=true}={}){
  let documents=[],saved=[...new Set((Array.isArray(savedNames)?savedNames:[]).filter(name=>typeof name==='string'&&name.trim()).map(name=>name.trim()))],sequence=0,revision=0,alive=true;
  const check=()=>{if(!alive)throw error('This offer was closed. Return to your workspace.','attachment_context_closed');};
  const metadata=doc=>({id:doc.id,name:doc.name,type:doc.type,size:doc.bytes.length,mimeType:'application/pdf'});
  const changed=()=>{revision++;};
  const missing=()=>saved.filter(name=>!documents.some(doc=>doc.name===name));
  const names=()=>[...new Set([...saved,...documents.map(doc=>doc.name)])];
  const find=id=>{const doc=documents.find(doc=>doc.id===id);if(!doc)throw error('Choose a document in this offer.');return doc;};
  function validate({acknowledged=false}={}){check();if(missing().length)throw error('Some saved files are missing. Attach them again or remove them from this packet.','attachments_missing');if(documents.some(doc=>doc.type!=='lead_based_paint')&&!acknowledged)throw error('Review the PDF labels and packet order, then confirm that you have authority to include them.','attachments_unacknowledged');return true;}
  return {
    snapshot(){check();return {documents:documents.map(metadata),missingNames:missing(),names:names(),revision,acknowledgementRequired:documents.some(doc=>doc.type!=='lead_based_paint')};},
    add(selections,{lead=false}={}){
      check();if(!Array.isArray(selections)||!selections.length)return {added:0};
      if(documents.length+selections.length>limits.maxFiles)throw error(`You can include up to ${limits.maxFiles} PDFs in this packet.`);
      const staged=[],known=new Set(documents.map(doc=>doc.name.toLowerCase()));
      for(const selection of selections){
        if(!validName(selection?.name))throw error('Choose a PDF with a readable filename of 180 characters or fewer.');const name=selection.name.trim();
        if(routeIabsToProfile&&isIabs(name))throw error('Save your brokerage IABS in Profile, then choose Include my IABS on this offer. This file was not added.','profile_iabs_required');
        if(known.has(name.toLowerCase()))throw error('This packet already includes a file with that name. Rename the new file before adding it.');known.add(name.toLowerCase());
        if(!pdf(selection.bytes)||selection.bytes.length>limits.maxFileBytes)throw error('Choose a readable PDF up to 2 MB.');
        if(selection.mimeType!=='application/pdf'&&!/\.pdf$/i.test(name))throw error('Choose a PDF document.');
        staged.push({id:`attachment-${++sequence}`,name,type:lead?'lead_based_paint':suggestedUploadedDisclosureType(name),bytes:new Uint8Array(selection.bytes)});
      }
      if([...documents,...staged].reduce((total,doc)=>total+doc.bytes.length,0)>limits.maxTotalBytes)throw error('Keep uploaded PDFs under 2.5 MB combined so the packet can be sent reliably.');
      documents.push(...staged);changed();return {added:staged.length};
    },
    setType(id,type){check();if(!types.some(([code])=>code===type))throw error('Choose a supported document type.');find(id).type=type;changed();},
    move(id,direction){check();if(![-1,1].includes(direction))throw error('Choose an adjacent packet position.');const index=documents.indexOf(find(id)),target=index+direction;if(target<0||target>=documents.length)return false;[documents[index],documents[target]]=[documents[target],documents[index]];changed();return true;},
    remove(id){check();const doc=find(id);documents=documents.filter(item=>item!==doc);saved=saved.filter(name=>name!==doc.name);doc.bytes.fill(0);changed();},
    removeMissing(){check();const absent=new Set(missing());saved=saved.filter(name=>!absent.has(name));changed();},
    validate,
    packet(options){validate(options);return documents.map(doc=>({name:doc.name,type:doc.type,size:doc.bytes.length,mimeType:'application/pdf',needsBuyerSignature:false,needsBuyerInitials:false,base64:encode(doc.bytes)}));},
    bytes(id){check();return new Uint8Array(find(id).bytes);},
    dispose(){alive=false;for(const doc of documents)doc.bytes.fill(0);documents=[];saved=[];revision++;}
  };
}
