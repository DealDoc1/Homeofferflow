import {CONTRACT_PDF_MAX_BYTES,validateContractPdf} from './contract-review-api.mjs';
export function createNativeContractPdf({File,Directory,Paths,DocumentPicker}) {
  const cached=()=>new File(Paths.cache,'homeofferflow-contract-review.pdf');
  let lane=Promise.resolve();
  const exclusive=work=>{const next=lane.catch(()=>{}).then(work);lane=next.catch(()=>{});return next;};
  const clearNow=async()=>{try{const file=cached();if(file.exists)await file.delete();return !cached().exists;}catch{return false;}};
  return Object.freeze({clear:()=>exclusive(clearNow),
    choose(isCurrent,{maxBytes=CONTRACT_PDF_MAX_BYTES}={}){return exclusive(async()=>{
      if(![CONTRACT_PDF_MAX_BYTES,20*1024*1024].includes(maxBytes))throw TypeError('A supported PDF limit is required.');
      if(!isCurrent())throw Error('Your account changed.');
      const result=await DocumentPicker.getDocumentAsync({type:'application/pdf',multiple:false,copyToCacheDirectory:true});
      if(result.canceled)return null;
      const asset=result.assets?.[0];let file,bytes,chosen;
      try{
        const root=new Directory(Paths.cache,'DocumentPicker').uri.replace(/\/?$/,'/');
        if(typeof asset?.uri!=='string'||!asset.uri.startsWith(root))throw Error('Choose a PDF from the document picker.');
        file=new File(asset.uri);
        if(!isCurrent())throw Error('Your account changed.');
        if(!file.exists||!Number.isSafeInteger(file.size)||file.size<5||file.size>maxBytes)throw Error(`Choose a valid PDF up to ${maxBytes/(1024*1024)} MB.`);
        bytes=await file.bytes();validateContractPdf(bytes,{maxBytes});if(!isCurrent())throw Error('Your account changed.');
        if(!await clearNow())throw Error('The previous contract preview could not be cleared.');
        chosen={name:typeof asset.name==='string'?asset.name.replace(/[\x00-\x1f\x7f]/g,'').slice(0,180):'Selected contract.pdf',bytes};
      }finally{
        try{if(file?.exists)await file.delete();if(file?.exists)throw Error('The private picker file could not be cleared.');}
        catch(error){bytes?.fill(0);throw error;}
        if(!chosen)bytes?.fill(0);
      }
      if(!isCurrent()){bytes?.fill(0);throw Error('Your account changed.');}
      return chosen;
    });},
    preview(bytes,isCurrent,{maxBytes=CONTRACT_PDF_MAX_BYTES}={}){return exclusive(async()=>{
      validateContractPdf(bytes,{maxBytes});if(!isCurrent())throw Error('Your account changed.');
      if(!await clearNow())throw Error('The previous contract preview could not be cleared.');
      if(!isCurrent())throw Error('Your account changed.');
      const file=cached();let opened=false;
      try{await file.create({overwrite:true});if(!isCurrent())throw Error('Your account changed.');await file.write(bytes);if(!isCurrent())throw Error('Your account changed.');
        if(!await File.canPreview(file))throw Error('A PDF viewer is not available on this device.');if(!isCurrent())throw Error('Your account changed.');
        await file.preview({title:'Original uploaded contract'});if(!isCurrent())throw Error('Your account changed.');opened=true;return {opened:true};
      }finally{if(!opened&&!await clearNow())throw Error('The private contract preview could not be cleared. Sign out and try again.');}
    });}
  });
}
