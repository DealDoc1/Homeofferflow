import {readFileSync} from 'node:fs';
import {prepareListingSigningReview,sendListingPacket} from '../src/api/listing-drafts.mjs';
const x=JSON.parse(readFileSync(0,'utf8')),calls=[];
const client={auth:{getSession:async()=>({data:{session:{user:{id:x.userId},access_token:'fictional'}}})}};
const options={fetchImpl:async(url,init)=>{const body=init.body?JSON.parse(init.body):null;if(body)calls.push(body);return Response.json(!body?{nativeListingSigningReviewVersion:1,nativeListingDeliveryVersion:1}:body.action==='review_native_listing_signing'?x.review:x.receipt);}};
const review=await prepareListingSigningReview(client,x.userId,x.agreement,x.contacts,options);
const delivered=await sendListingPacket(client,x.userId,x.agreement,review,{...options,confirmed:true});
process.stdout.write(JSON.stringify({body:calls.at(-1),delivered}));
