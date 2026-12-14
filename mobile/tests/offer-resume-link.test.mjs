import assert from 'node:assert/strict';
import test from 'node:test';
import { buildOfferResumeUrl, openGuidedFormsInWebWorkspace, openNewOfferInWebWorkspace, openOfferDuplicateInWebWorkspace, openOfferInWebWorkspace, openOfferTermsInWebWorkspace, openPreparedDocumentsInWebWorkspace, openRepresentationPackageInWebWorkspace, openListingToolsInWebWorkspace } from '../src/navigation/offer-resume-link.mjs';

const offerId = '06f28c18-bfc5-4a19-92b0-7c0893d92b62';

test('builds a canonical web handoff with the offer ID in the fragment', () => {
  const url = new URL(buildOfferResumeUrl(offerId));
  assert.equal(url.origin, 'https://www.homeofferflow.com');
  assert.equal(url.search, '');
  assert.equal(new URLSearchParams(url.hash.slice(1)).get('hof_resume_offer'), offerId);
});

test('rejects malformed IDs and requires a native URL opener', async () => {
  assert.throws(() => buildOfferResumeUrl('../other-account'), /valid saved offer ID/);
  await assert.rejects(openOfferInWebWorkspace({}, offerId), /platform URL opener/);
});

test('opens the existing web workspace handoff', async () => {
  const opened = [];
  await openOfferInWebWorkspace({ openURL: async (url) => opened.push(url) }, offerId);
  assert.equal(opened.length, 1);
  assert.equal(new URLSearchParams(new URL(opened[0]).hash.slice(1)).get('hof_resume_offer'), offerId);
});

test('opens Guided Forms through the canonical web workspace', async () => {
  const opened = [];
  await openGuidedFormsInWebWorkspace({ openURL: async (url) => opened.push(url) });
  const url = new URL(opened[0]);
  assert.equal(url.origin, 'https://www.homeofferflow.com');
  assert.equal(url.searchParams.get('agent'), '1');
  assert.equal(url.searchParams.get('workspace'), 'relationship');
  assert.equal(url.hash, '');
  await assert.rejects(openGuidedFormsInWebWorkspace({}), /platform URL opener/);
});

test('opens buyer or tenant representation agreement choices in the web workspace', async () => {
  const opened = [];
  const linking = { openURL: async (url) => opened.push(url) };
  await openRepresentationPackageInWebWorkspace(linking, 'buyer');
  await openRepresentationPackageInWebWorkspace(linking, 'tenant');
  assert.equal(new URL(opened[0]).origin, 'https://www.homeofferflow.com');
  assert.equal(new URLSearchParams(new URL(opened[0]).hash.slice(1)).get('hof_mobile_representation_package'), 'buyer');
  assert.equal(new URLSearchParams(new URL(opened[1]).hash.slice(1)).get('hof_mobile_representation_package'), 'tenant');
  await assert.rejects(openRepresentationPackageInWebWorkspace(linking, 'seller'), /buyer or tenant/);
  await assert.rejects(openRepresentationPackageInWebWorkspace({}, 'buyer'), /platform URL opener/);
});

test('opens Seller or Landlord listing tools through the canonical web workspace', async () => {
  const opened = [];
  const linking = { openURL: async (url) => opened.push(url) };
  await openListingToolsInWebWorkspace(linking, 'seller');
  await openListingToolsInWebWorkspace(linking, 'landlord');
  assert.equal(new URL(opened[0]).origin, 'https://www.homeofferflow.com');
  assert.equal(new URL(opened[0]).searchParams.get('workflow'), 'sale_listing');
  assert.equal(new URL(opened[1]).searchParams.get('workflow'), 'lease_listing');
  assert.ok(opened.every(value => new URL(value).searchParams.get('agent') === '1' && !new URL(value).hash));
  await assert.rejects(openListingToolsInWebWorkspace(linking, 'tenant'), /seller or landlord/);
  await assert.rejects(openListingToolsInWebWorkspace({}, 'seller'), /platform URL opener/);
});

test('opens the existing prepared-agreements view through the canonical web workspace', async () => {
  const opened = [];
  await openPreparedDocumentsInWebWorkspace({ openURL: async (url) => opened.push(url) });
  const url = new URL(opened[0]);
  assert.equal(url.origin, 'https://www.homeofferflow.com');
  assert.equal(url.search, '');
  assert.equal(new URLSearchParams(url.hash.slice(1)).get('hof_mobile_prepared_documents'), '1');
  await assert.rejects(openPreparedDocumentsInWebWorkspace({}), /platform URL opener/);
});

test('opens the existing agent offer chooser without putting intent in a request URL', async () => {
  const opened = [];
  await openNewOfferInWebWorkspace({ openURL: async (url) => opened.push(url) });
  const url = new URL(opened[0]);
  assert.equal(url.origin, 'https://www.homeofferflow.com');
  assert.equal(url.search, '');
  assert.equal(new URLSearchParams(url.hash.slice(1)).get('hof_mobile_start_offer'), '1');
});

test('opens the allow-listed saved-terms flow for a valid offer ID', async () => {
  const opened = [];
  await openOfferTermsInWebWorkspace({ openURL: async (url) => opened.push(url) }, offerId);
  const url = new URL(opened[0]);
  assert.equal(url.origin, 'https://www.homeofferflow.com');
  assert.equal(url.search, '');
  assert.equal(new URLSearchParams(url.hash.slice(1)).get('hof_mobile_reuse_terms'), offerId);
  await assert.rejects(openOfferTermsInWebWorkspace({ openURL: async () => {} }, 'bad-id'), /valid saved offer ID/);
});

test('opens the existing duplicate flow for a valid offer ID', async () => {
  const opened = [];
  await openOfferDuplicateInWebWorkspace({ openURL: async (url) => opened.push(url) }, offerId);
  const url = new URL(opened[0]);
  assert.equal(url.origin, 'https://www.homeofferflow.com');
  assert.equal(url.search, '');
  assert.equal(new URLSearchParams(url.hash.slice(1)).get('hof_mobile_duplicate_offer'), offerId);
  await assert.rejects(openOfferDuplicateInWebWorkspace({ openURL: async () => {} }, 'bad-id'), /valid saved offer ID/);
});
