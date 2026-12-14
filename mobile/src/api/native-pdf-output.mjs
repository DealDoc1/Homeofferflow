const actions=new Set(['preview','print','share']);
export function createNativePdfOutput({File,Print,Sharing}){
 const validate=(file,action)=>{
  let uri;try{uri=new URL(file?.uri);}catch{}
  if(!uri||uri.protocol!=='file:'||uri.host||uri.search||uri.hash||uri.pathname.startsWith('//')||!actions.has(action)||!file?.exists||typeof file.uri!=='string'||!file.uri.startsWith('file://')||/[\r\n]/.test(file.uri))throw new Error('A private local PDF is required.');
 };
 return Object.freeze({
  async available(file,action='preview'){
   validate(file,action);
   if(action==='preview')return typeof File?.canPreview==='function'&&await File.canPreview(file);
   if(action==='print')return typeof Print?.printAsync==='function';
   return typeof Sharing?.shareAsync==='function'&&typeof Sharing?.isAvailableAsync==='function'&&await Sharing.isAvailableAsync();
  },
  async open(file,{action='preview',title='Offer PDF'}={}){
   validate(file,action);
   if(action==='preview'){await file.preview({title});return {opened:true};}
   if(action==='print'){
    if(typeof Print?.printAsync!=='function')throw new Error('Printing is unavailable on this device.');
    // Pass the original local PDF; never regenerate HTML, choose a printer or bypass its dialog.
    await Print.printAsync({uri:file.uri});
   }else{
    if(typeof Sharing?.shareAsync!=='function')throw new Error('Sharing is unavailable on this device.');
    await Sharing.shareAsync(file.uri,{mimeType:'application/pdf',UTI:'com.adobe.pdf',dialogTitle:title});
   }
   // Device APIs do not prove a print job, saved file or recipient delivery completed.
   return {dialogOpened:true,action};
  }
 });
}
