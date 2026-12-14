// Generated from assets/saved-disclosure-attachment.js; do not edit.
const normalize = value => String(value || '').toLowerCase().replace(/[^\p{L}\p{N}_]+/gu, ' ').trim();
export function matches(saved, property) {
    return Boolean(property.address && normalize(saved) && [property.address,
      [property.address, property.city, property.state || 'TX', property.zip].filter(Boolean).join(' ')]
      .map(normalize).includes(normalize(saved)));
  }
export function eligible(draft,property){
    return Boolean(Array.isArray(draft.buyer_names)&&!draft.buyer_names.length&&matches(draft.property_address,property)
      &&(draft.status==='signed'&&draft.signwell_document_id||draft.status==='draft'&&draft.seller_review_attested===true
        &&!draft.signwell_document_id&&!draft.signature_offer_id&&!draft.signature_packet_id));
  }
export function validatePreview(data,id){
    if(!data||data.previewOnly!==true||data.signatureRequestCreated!==false||data.disclosureId!==id
      ||!/^[a-f0-9]{64}$/.test(data.contentFingerprint||'')||!data.reviewRevision||typeof data.pdfBase64!=='string'||!data.pdfBase64
      ||!Array.isArray(data.recipients)||!data.recipients.some(row=>row?.role==='Seller')||!data.recipients.some(row=>row?.role==='Buyer'))
      throw Error('The disclosure preview could not be confirmed. Please try again.');
  }
