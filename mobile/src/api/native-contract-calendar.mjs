// Private calendar file, retained only until next output or app cache cleanup.
export function createNativeContractCalendar({File,Paths,Sharing}){
 if(!File||!Paths?.cache||typeof Sharing?.isAvailableAsync!=='function'||typeof Sharing?.shareAsync!=='function')throw TypeError('Native calendar sharing adapters are required.');
 let epoch=0,pending=null,cleanup=Promise.resolve(true),cleaning=0;
 const cached=()=>new File(Paths.cache,'homeofferflow-contract-timeline.ics');
 const remove=async()=>{try{const file=cached();if(file.exists)await file.delete();return !cached().exists;}catch{return false;}};
 return Object.freeze({
  share({text,isCurrent,verify}){
   if(pending||cleaning)return Promise.reject(Error('Calendar output or private cleanup is still running. Try again shortly.'));
   if(typeof text!=='string'||text.length>64000||!text.startsWith('BEGIN:VCALENDAR\r\n')||!text.endsWith('END:VCALENDAR\r\n')||typeof isCurrent!=='function'||typeof verify!=='function')return Promise.reject(Error('Choose confirmed saved contract dates.'));
   const request=epoch,check=()=>{if(request!==epoch||!isCurrent())throw Error('The timeline closed before calendar sharing completed.');};
   const work=(async()=>{
    let opened=false;
    try{
     check();if(!await Sharing.isAvailableAsync())throw Error('Calendar sharing is unavailable on this device.');check();
     await verify();check();if(!await remove())throw Error('The previous private calendar could not be cleared.');check();
     const file=cached();await file.create({overwrite:false});check();await file.write(text);check();
     const uri=new URL(file.uri);if(uri.protocol!=='file:'||uri.host||uri.search||uri.hash||/[\r\n]/.test(file.uri)||!file.exists||!Number.isSafeInteger(file.size)||file.size>64000||file.size<1||typeof file.text!=='function'||await file.text()!==text)throw Error('The private calendar file could not be verified.');
     check();await verify();check();
     await Sharing.shareAsync(file.uri,{mimeType:'text/calendar',UTI:'public.calendar-event',dialogTitle:'Saved contract dates'});check();opened=true;
     return{dialogOpened:true,action:'share_calendar'};
    }finally{if(!opened&&!await remove())throw Error('Private calendar cleanup could not be confirmed. Close this screen and retry cleanup.');}
   })();pending=work;work.finally(()=>{if(pending===work)pending=null;}).catch(()=>{});return work;
  },
  clear(){epoch++;cleaning++;const next=cleanup.catch(()=>false).then(async()=>{if(pending)try{await pending;}catch{}return remove();});cleanup=next;return next.finally(()=>{cleaning--;});}
 });
}
