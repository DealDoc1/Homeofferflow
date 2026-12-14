import assert from 'node:assert/strict';
import test from 'node:test';
import {displayOfferStatus, hasActiveDeliveryBounce} from '../src/data/agent-workspace.mjs';
import {filterRecentOffers} from '../src/data/offer-search.mjs';
import {offerCardHost} from './helpers/offer-card-host.mjs';

const offer = {id:'22222222-2222-4222-8222-222222222222', property_address:'2 Fictional QA Street', buyer_name:'QA Buyer', status:'Sent', signwell_status:'Fully Signed'};
const card = row => offerCardHost({offer:row, onOpenOffer:async()=>{}, onReuseTerms:async()=>{}, onDuplicateOffer:async()=>{}, onDownloadCompletedPdf:async()=>{}});

test('fully signed aliases show completion and join loaded Complete search results', () => {
  for (const value of ['Fully Signed', 'fully_signed', 'FULLY-SIGNED', '  fully   signed  ']) {
    for (const row of [{...offer,signwell_status:value}, {...offer,signwell_status:null,status:value}]) {
      assert.equal(displayOfferStatus(row), 'Buyer Signatures Complete');
      assert.deepEqual(filterRecentOffers([row], 'signatures complete', 'complete'), [row]);
      assert.deepEqual(filterRecentOffers([row], '', 'in_progress'), []);
      assert.equal(hasActiveDeliveryBounce({...row,email_delivery_bounced:true}), false);
    }
  }
});

test('fully signed card restores the existing guarded signed PDF action without claiming seller acceptance', async () => {
  let downloads=0;
  const ui=card(offer);
  ui.render({onDownloadCompletedPdf:async row=>{assert.equal(row.id,offer.id);downloads++;}});
  assert.match(ui.text, /Buyer Signatures Complete/);
  assert.doesNotMatch(ui.text, /Contract accepted|Under contract/);
  await ui.button('Open completed PDF for').props.onPress();
  assert.equal(downloads,1);
  ui.unmount();
});

test('current provider states take precedence over historical fully signed record status', () => {
  for (const value of ['draft','signed','pending','cancelled','future_provider_state','accepted']) {
    const row={...offer,status:'Fully Signed',signwell_status:value};
    assert.notEqual(displayOfferStatus(row),'Buyer Signatures Complete');
    assert.deepEqual(filterRecentOffers([row],'','complete'),[]);
    const ui=card(row);
    assert.equal(ui.button('Open completed PDF for'),undefined);
    ui.unmount();
  }
});
