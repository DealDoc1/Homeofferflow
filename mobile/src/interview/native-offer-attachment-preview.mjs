import {WEB_ATTACHMENT_LIMITS as limits} from './web-offer-rules.generated.mjs';
import {accountChangedError} from '../auth/session-recovery-fetch.mjs';
// One app runtime adapter; this fixed private copy must also be cleared on
// sign-out/account change before the full native offer route is activated.
export function createOfferAttachmentPreview({File,Paths,packet=false,output}){
  if(!File||!Paths?.cache||typeof File.canPreview!=='function')throw new TypeError('Native PDF preview adapters are required.');
  let epoch=0,pending=null;
  const cached=()=>new File(Paths.cache,packet?'homeofferflow-offer-packet.pdf':'homeofferflow-offer-attachment.pdf');
  const remove=async()=>{const file=cached();if(file.exists)await file.delete();};
  return {
    open({bytes,isCurrent=()=>true,action='preview'}){
      if(!['preview','print','share'].includes(action)||(!output&&action!=='preview'))return Promise.reject(new Error('This PDF action is unavailable.'));
      if(pending)return Promise.reject(new Error('Another PDF is already opening. Wait for it to finish.'));
      if(!(bytes instanceof Uint8Array)||bytes.length>(packet?5*1024*1024:limits.maxFileBytes)||![37,80,68,70,45].every((byte,index)=>bytes[index]===byte))return Promise.reject(new Error('Choose a readable PDF attachment.'));
      const owned=new Uint8Array(bytes),request=epoch;
      const check=()=>{if(request!==epoch||!isCurrent())throw accountChangedError();};
      const work=(async()=>{
        let file,opened=false;
        try{check();await remove();check();file=cached();await file.create({overwrite:true});check();await file.write(owned);check();if(!await (output?output.available(file,action):File.canPreview(file)))throw new Error(action==='preview'?'A PDF viewer is not available on this device.':'This PDF action is not available on this device.');check();const result=output?await output.open(file,{action,title:packet?'Offer packet':'Offer attachment'}):await file.preview({title:packet?'Offer packet':'Offer attachment'});check();opened=true;return action==='preview'?{opened:true}:result;}
        finally{owned.fill(0);if(file?.exists&&!opened)await file.delete();}
      })();
      pending=work;work.finally(()=>{if(pending===work)pending=null;}).catch(()=>{});return work;
    },
    async clear(){epoch++;if(pending)try{await pending;}catch{/* remove failed or interrupted preview copy below */}await remove();return true;}
  };
}
