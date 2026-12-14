import {MAX_REPRESENTATION_PDF_BYTES,REPRESENTATION_CODES,projectRepresentationSigningReview,projectRepresentationRecoveryReview} from '../api/representation-drafts.mjs';
import {createStandaloneDeliveryReview} from '../data/standalone-delivery-review.mjs';
export function createRepresentationDeliveryReview(options){
 return createStandaloneDeliveryReview({...options,formCodes:REPRESENTATION_CODES,maxPdfBytes:MAX_REPRESENTATION_PDF_BYTES,projectSigningReview:projectRepresentationSigningReview,projectRecoveryReview:projectRepresentationRecoveryReview});
}
