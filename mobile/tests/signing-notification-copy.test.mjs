import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSigningNotificationCopy } from '../src/data/signing-notification-copy.mjs';
import { displayOfferStatus,offerStatusTone } from '../src/data/agent-workspace.mjs';

test('recognized signing states map to fixed, content-free notification copy', () => {
  assert.deepEqual(buildSigningNotificationCopy({ type: 'signing_status', status: 'signed' }), {
    title: 'Document signed',
    body: 'A participant completed a signature.',
  });
  assert.deepEqual(buildSigningNotificationCopy({ type: 'signing_status', status: 'unknown provider state' }), null);
  assert.deepEqual(buildSigningNotificationCopy({ type: 'signing_status', status: ' SENT ' }), {
    title: 'Signature requested',
    body: 'A document is ready for signing.',
  });
});

test('partial signatures stay distinct from provider-confirmed packet completion', () => {
  for (const status of ['Partially Signed', 'Partially Buyer Signed', 'in progress', 'Buyer Signed', 'buyer___signed', 'buyer\t signed']) {
    assert.deepEqual(buildSigningNotificationCopy({ type: 'signing_status', status }), {
      title: 'Signing in progress',
      body: 'A participant signed; other signatures may still be needed.',
    });
  }
  for (const status of ['complete', 'completed', 'fully signed']) {
    assert.deepEqual(buildSigningNotificationCopy({ type: 'signing_status', status }), {
      title: 'Signing complete',
      body: 'All required signatures for this request are complete.',
    });
  }
});

test('notification and raw status tones agree with saved-offer completion semantics',()=>{
  for(const status of ['signed','Buyer Signed','buyer___signed','partially signed']){
    assert.equal(displayOfferStatus({signwell_status:status}),'Partially Signed');
    assert.equal(offerStatusTone(status),'pending');
    const copy=buildSigningNotificationCopy({type:'signing_status',status});
    assert.doesNotMatch(copy.title,/complete/i);assert.doesNotMatch(copy.body,/all.*complete/i);
  }
  for(const status of ['complete','completed','fully_signed','Buyer Signatures Complete']){
    assert.equal(displayOfferStatus({signwell_status:status}),'Buyer Signatures Complete');
    assert.equal(offerStatusTone(status),'success');
  }
  // Legacy saved status has a separate explicit interpretation. A raw provider
  // 'signed' event cannot borrow that whole-offer completion inference.
  assert.equal(displayOfferStatus({status:'signed'}),'Buyer Signatures Complete');
  assert.equal(offerStatusTone(displayOfferStatus({status:'signed'})),'success');
  assert.equal(offerStatusTone('accepted'),'neutral');
});

test('buyer-side completion never announces seller acceptance or complete transaction signatures',()=>{
  const copy=buildSigningNotificationCopy({type:'signing_status',status:' Buyer__Signatures--Complete '});
  assert.deepEqual(copy,{title:'Buyer-side signing complete',body:'Buyer-side signatures are complete. Confirm seller acceptance separately.'});
  assert.doesNotMatch(copy.title,/all signatures/i);
});

test('untrusted recipient, transaction, provider, and URL fields never enter the payload', () => {
  const copy = buildSigningNotificationCopy({
    type: 'signing_status',
    status: 'signed',
    buyerName: 'Private Buyer',
    propertyAddress: '123 Private Street',
    email: 'buyer@example.com',
    documentId: 'provider-document-id',
    signingUrl: 'https://example.com/private-signing-link',
    message: 'Private provider message',
  });
  assert.deepEqual(copy, {
    title: 'Document signed',
    body: 'A participant completed a signature.',
  });
  assert.equal(JSON.stringify(copy).includes('Private'), false);
  assert.equal(JSON.stringify(copy).includes('example.com'), false);
});

test('unknown, malformed, or non-signing events produce no notification', () => {
  for (const event of [null, [], {}, { type: 'offer_status', status: 'signed' },
    { type: 'signing_status', status: {} }, { type: 'signing_status', status: 'buyer closed' }]) {
    assert.equal(buildSigningNotificationCopy(event), null);
  }
});
