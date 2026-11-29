// Actual interview/CSS with fictional transport. No network or signing calls.
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../..'),out=path.resolve(process.argv[2]||'/private/tmp/hof-lease-interview-20261128');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const styles=[...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/g)].map(m=>m[1]).join('\n');
const packageStart=html.indexOf('  window.hofOpenAgentPackageInterview =');
const packageEnd=html.indexOf('  // The agent workspace begins with the transaction',packageStart);
if(packageStart<0||packageEnd<packageStart)throw new Error('Package entry missing');
const packageInterview=html.slice(packageStart,packageEnd);
const model=require(path.join(root,'assets/txr1102-interview.js'));
const seed={landlord_one:'José 李 QA Landlord',landlord_two:'Zoë QA Landlord',property_address:'100 Fictional Rental Lane, Plano, TX',listing_price:'2500',lease_min_months:'12',lease_max_months:'24',term_start:'2026-11-01',term_end:'2027-03-01',fee_scope:'with_other_broker',fee_basis:'month_percentage',fee_amount:'100',cobroker_basis:'month_percentage',cobroker_amount:'50',renewal_basis:'other',renewal_other:'No renewal compensation',sale_fee_basis:'percentage',sale_fee_amount:'0',mls_filing:'none',keybox:'no',intermediary:'not_authorized',hoa:'no',make_ready:'not_authorized',signer_plan:'clients_and_associate',built_before_1978:'unanswered',include_rental_preferences:'no',addenda:['A']};
const data=model.collect({get:key=>seed[key]??'',getAll:key=>seed[key]||[]});
const record={id:'cccccccc-cccc-4ccc-8ccc-cccccccccccc',form_code:'TXR-1102',form_source_id:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',client_names:data.clientNames,agreement_data:data.agreementData,status:'draft',updated_at:'2026-11-28T12:00:00Z'};
fs.mkdirSync(path.join(out,'assets'),{recursive:true});
for(const name of ['txr1102-interview.js','txr1101-interview.css'])fs.copyFileSync(path.join(root,'assets',name),path.join(out,'assets',name));
fs.writeFileSync(path.join(out,'index.html'),`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; connect-src 'none'; img-src 'self' data:"><title>Local QA — lease listing interview</title><style>${styles}</style><link rel="stylesheet" href="/assets/txr1101-interview.css"></head><body><main style="max-width:760px;margin:3rem auto;padding:1rem"><h1>Local lease interview QA</h1><p>Fictional data only. No documents or messages are sent.</p><button id="entry" class="btn-primary">Lease listing workflow</button><button id="start" class="btn-primary">Prepare lease listing</button><button id="edit" class="btn-secondary">Edit saved lease listing</button><p id="qaStatus" role="status"></p><pre id="qaRequests" style="white-space:pre-wrap;overflow-wrap:anywhere"></pre></main><script>
window.showAccountTab=()=>{};
window.hofAuth={role:'agent',session:{user:{id:'qa-agent'},access_token:'fictional-qa-token'}};
window.hofLoadApprovedBrokerageSource=async()=>({id:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'});
let record=${JSON.stringify(record)},count=0;const mode=new URLSearchParams(location.search).get('mode');
window.fetch=async(url,options={})=>{
 if(!url.startsWith('/api/admin-dashboard'))throw new Error('External calls are forbidden');
 if(url.includes('scope=txr1101_context'))return {ok:true,status:200,json:async()=>({brokerage:{name:'Independent QA Realty'},noticeContacts:{address:'10 Fictional Office Lane',city_state_zip:'Dallas, TX 75201',phone:'214-555-0100',email:'qa-office@example.test'}})};
 if(!options.method)return {ok:true,status:200,json:async()=>({agreement:record})};
 const body=JSON.parse(options.body);if(!['create_txr_1102_draft','update_txr_1102_draft'].includes(body.action))throw new Error('Unexpected action');count++;
 document.getElementById('qaRequests').textContent=JSON.stringify({requestCount:count,lastRequest:body},null,2);
 if(mode==='lost-save')throw new Error('Synthetic lost response');
 if(mode==='conflict')return {ok:false,status:409,json:async()=>({refreshRequired:true})};
 if(mode==='switch-account')window.hofAuth.session.user.id='other-agent';
 record={...record,client_names:body.clientNames,agreement_data:body.agreementData,updated_at:'2026-11-28T12:00:'+String(count).padStart(2,'0')+'Z'};
 return {ok:true,status:200,json:async()=>({agreement:record})};
};
window.hofOpenPreparedAgreement=async(id,isCurrent)=>{if(!isCurrent())return false;document.getElementById('qaStatus').textContent='Prepared documents opened for '+id;return true;};
</script><script>${packageInterview}</script><script src="/assets/txr1102-interview.js"></script><script>
document.getElementById('entry').onclick=()=>hofOpenAgentPackageInterview('lease_listing');
document.getElementById('start').onclick=()=>hofOpenTxr1102Draft({workspace:{property_address:'100 Fictional Rental Lane, Plano, TX',seller_names:['José 李 QA Landlord']}});
document.getElementById('edit').onclick=()=>hofOpenTxr1102Draft({agreementId:record.id});
</script></body></html>`);console.log(out);
