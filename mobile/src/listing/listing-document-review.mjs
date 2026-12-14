import {LISTING_CODES} from '../api/listing-drafts.mjs';
import {MAX_REPRESENTATION_PDF_BYTES} from '../api/representation-drafts.mjs';
import {createStandaloneDocumentReview} from '../data/standalone-document-review.mjs';
// Only a confirmed preview can acknowledge an explicitly bound recovery request.
// Printing/sharing never acknowledges it, and this controller cannot send.
export function createListingDocumentReview(options){
 return createStandaloneDocumentReview({...options,formCodes:LISTING_CODES,maxPdfBytes:MAX_REPRESENTATION_PDF_BYTES});
}
