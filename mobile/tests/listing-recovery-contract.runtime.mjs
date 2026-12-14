import {readFileSync} from 'node:fs';
import {prepareListingRecovery,loadListingRecoveryPdf,recoverListingPacket} from '../src/api/listing-drafts.mjs';
const x=JSON.parse(readFileSync(0,'utf8')),calls=[];
const client={auth:{getSession:async()=>({data:{session:{user:{id:x.userId},access_token:'fictional'}}})}};
const options={fetchImpl:async(url,init)=>{const body=init.body?JSON.parse(init.body):null;if(!body)return Response.json({nativeListingRecoveryVersion:1});calls.push(body);if(body.action==='preview_native_listing_recovery')return new Response(Buffer.from(x.pdf,'base64'),{headers:{...x.headers,'Content-Type':'application/pdf'}});return Response.json(body.action==='review_native_listing_recovery'?x.review:x.receipt);}};
const review=await prepareListingRecovery(client,x.userId,x.agreement,options);
const pdf=await loadListingRecoveryPdf(client,x.userId,x.agreement,review,options);
const delivered=await recoverListingPacket(client,x.userId,x.agreement,review,{...options,confirmed:true});
process.stdout.write(JSON.stringify({calls,bytes:pdf.length,delivered}));
