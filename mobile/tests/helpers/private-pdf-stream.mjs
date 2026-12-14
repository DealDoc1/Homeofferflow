// Controlled response chunks for offline transport tests; never contacts a service.
export function privatePdfStream(parts,headers={}){
 let reads=0,cancels=0,releases=0;
 return {response:{ok:true,status:200,headers:new Headers({'Content-Type':'application/pdf',...headers}),body:{getReader:()=>({async read(){return reads<parts.length?{done:false,value:parts[reads++]}:{done:true};},cancel(){cancels++;},releaseLock(){releases++;}})},arrayBuffer(){throw Error('Unbounded fallback must not run');}},reads:()=>reads,cancels:()=>cancels,releases:()=>releases};
}
