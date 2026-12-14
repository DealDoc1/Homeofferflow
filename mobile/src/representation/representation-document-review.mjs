import {MAX_REPRESENTATION_PDF_BYTES,REPRESENTATION_CODES} from '../api/representation-drafts.mjs';
import {createStandaloneDocumentReview} from '../data/standalone-document-review.mjs';
// Keep the existing representation public API and form allowlist fixed.
export function createRepresentationDocumentReview(options){
 return createStandaloneDocumentReview({...options,formCodes:REPRESENTATION_CODES,maxPdfBytes:MAX_REPRESENTATION_PDF_BYTES});
}
