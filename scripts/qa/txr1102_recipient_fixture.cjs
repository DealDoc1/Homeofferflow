// Actual prepared-document/send UI with fictional data and no backend/provider.
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../..'),out=path.resolve(process.argv[2]||'/private/tmp/hof-lease-recipient-20261128');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const queue=html.match(/<script id="hof-standalone-agreement-signing-v1">([\s\S]*?)<\/script>/)?.[1];if(!queue)throw new Error('Queue missing');
const styles=[...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/g)].map(m=>m[1]).join('\n');
fs.mkdirSync(out,{recursive:true});
fs.writeFileSync(path.join(out,'index.html'),`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; connect-src 'none'; img-src 'self' data:"><title>Local QA — lease recipient review</title><style>${styles}</style></head><body><main style="max-width:760px;margin:3rem auto;padding:1rem"><h1>Local lease recipient review</h1><p>Fictional data only. No messages or documents are sent.</p><section id="accountPanelDashboard"></section><pre id="qaRequests" style="white-space:pre-wrap;overflow-wrap:anywhere"></pre></main><script>
window.hofAuth={session:{user:{id:'qa-agent'},access_token:'fictional-token'}};
const record={id:'cccccccc-cccc-4ccc-8ccc-cccccccccccc',form_code:'TXR-1102',client_names:['José 李 QA Landlord'],status:'draft',updated_at:'2026-11-28T12:00:00Z'};
window.fetch=async(url,options={})=>{
 if(!url.startsWith('/api/admin-dashboard'))throw new Error('External call forbidden');
 if(options.method){const body=JSON.parse(options.body);document.getElementById('qaRequests').textContent=JSON.stringify(body,null,2);return {ok:false,status:400,json:async()=>({error:'Fictional fixture does not send invitations.',deliveryUnconfirmed:true})};}
 if(url.includes('scope=standalone_signing_recipients'))return {ok:true,status:200,json:async()=>({agreementId:record.id,recipients:[{id:'1',name:'José 李 QA Landlord',label:'Landlord 1',email:'landlord@example.test',emailEditable:true},{id:'associate',name:'QA Associate',label:'Associate signer (your account)',email:'agent@example.test',emailEditable:false}],packetFingerprint:'a'.repeat(64),packet:{pageCount:14,included:['Lease listing agreement','Rental flood disclosure','Lead-based paint disclosure for a lease'],pending:['Information About Brokerage Services'],otherDocuments:'',remainingActions:['Tenant receipt and signature remain to be completed.','Lead pamphlet and report delivery remain separate from this signing packet.']}})};
 return {ok:true,status:200,json:async()=>({agreements:[record],signingEnabled:true,signingFormCodes:['TXR-1102']})};
};
</script><script>${queue}</script></body></html>`);console.log(out);
