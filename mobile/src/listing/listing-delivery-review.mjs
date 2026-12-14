import {LISTING_CODES,projectListingSigningReview,projectListingRecoveryReview} from '../api/listing-drafts.mjs';
import {MAX_REPRESENTATION_PDF_BYTES} from '../api/representation-drafts.mjs';
import {createStandaloneDeliveryReview} from '../data/standalone-delivery-review.mjs';
export function createListingDeliveryReview(options){
 return createStandaloneDeliveryReview({...options,formCodes:LISTING_CODES,maxPdfBytes:MAX_REPRESENTATION_PDF_BYTES,projectSigningReview:projectListingSigningReview,projectRecoveryReview:projectListingRecoveryReview});
}
