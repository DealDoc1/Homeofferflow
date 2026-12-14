import {createStandaloneDeliveryReview} from '../data/standalone-delivery-review.mjs';
import {AMENDMENT_SIGNING_PDF_MAX_BYTES} from '../api/amendment-signing-review.mjs';
import {projectAmendmentDeliveryReview,projectAmendmentRecoveryReview} from '../api/amendment-delivery.mjs';
export function createAmendmentDeliveryReview(options){
 return createStandaloneDeliveryReview({...options,formCodes:['TREC-39-11'],maxClientNames:4,maxPdfBytes:AMENDMENT_SIGNING_PDF_MAX_BYTES,projectSigningReview:projectAmendmentDeliveryReview,projectRecoveryReview:projectAmendmentRecoveryReview});
}
