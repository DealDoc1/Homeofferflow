import {listingReviewFixture,owner} from './listing-signing-review-fixture.mjs';
import {createNativeListingRuntime} from '../../src/listing/native-listing-runtime.mjs';
export {owner};
export async function nativeListingDeliveryFixture(code='TXR-1101',options={}){
 const f=await listingReviewFixture(code),outputs=[];let current=true;
 const runtime=createNativeListingRuntime({client:f.client,secureStore:f.secureStore,uuid:f.sdk,apiOptions:f.options});
 const makeSession=()=>runtime.createSession({userId:owner,isCurrent:()=>current}),session=makeSession();
 const requestId=[...f.values.entries()].find(([key])=>key.startsWith('hof.listing-create.'))[1];
 const preview=async input=>{outputs.push(input);if(options.preview)return options.preview(input);return input.action==='preview'?{opened:true}:{dialogOpened:true};};
 const review=session.createDeliveryReview({agreementId:f.row.id,requestId},preview);
 const ready=async()=>{await review.load();review.setClientEmail(0,'seller@example.test');await review.prepare();await review.open();review.setConfirmed(true);return review;};
 return {...f,runtime,session,makeSession,preview,outputs,review,ready,requestId,setCurrent:value=>{current=value;}};
}
