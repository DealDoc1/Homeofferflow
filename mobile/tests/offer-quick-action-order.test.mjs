import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const app = await readFile(fileURLToPath(new URL('../App.jsx', import.meta.url)), 'utf8');
const listHeaderStart = app.indexOf('ListHeaderComponent={<View style={styles.listHeading}>');
const listHeaderEnd = app.indexOf('ListEmptyComponent={workspace.offers.length', listHeaderStart);
const listHeader = app.slice(listHeaderStart, listHeaderEnd);

test('keeps offer creation ahead of search and filters', () => {
  const heading = listHeader.indexOf('Recent offers');
  const profileNudge = listHeader.indexOf('Finish setting up your profile');
  const createDraft = listHeader.indexOf('accessibilityLabel="Create an offer draft in the app"');
  const startOffer = listHeader.indexOf("'Start a full offer in HomeOfferFlow'");
  const offerSearch = listHeader.indexOf('<View style={styles.offerSearchRow}>');
  const statusFilters = listHeader.indexOf('contentContainerStyle={styles.offerStatusFilters}');

  assert.ok(heading >= 0);
  assert.ok(createDraft > heading);
  assert.ok(startOffer > createDraft);
  assert.ok(profileNudge > startOffer);
  assert.ok(offerSearch > startOffer);
  assert.ok(statusFilters > offerSearch);
  assert.equal((listHeader.match(/accessibilityLabel="Create an offer draft in the app"/g) || []).length, 1);
  assert.equal((listHeader.match(/'Start a full offer in HomeOfferFlow'/g) || []).length, 1);
});

test('keeps representation, Guided Forms, and Listing Tools actions persistent outside the scrolling offers list', () => {
  const listEnd = app.indexOf('      {draftEditorOpen && <OfferDraftEditor');
  const dockStart = app.indexOf("{tab === 'offers' && <View accessibilityLabel=\"Document actions\" style={styles.packetActionDock}>");
  const dockEnd = app.indexOf('</View>}', dockStart);
  const dock = app.slice(dockStart, dockEnd);
  const actionsConditionalEnd = app.lastIndexOf('      )}', dockStart);

  assert.ok(dockStart > actionsConditionalEnd);
  assert.ok(dockEnd < listEnd);
  assert.match(dock, /'Representation'/);
  assert.match(dock, /'Guided Forms'/);
  assert.match(dock, /'Listing Tools'/);
  assert.match(dock, /prepare and review its packet inside the app/i);
  assert.match(dock, /disabled=\{Boolean\(openingDocumentWorkflow\)\}/);
  assert.equal((app.match(/accessibilityLabel=\{openingDocumentWorkflow === 'representation'/g) || []).length, 1);
  assert.equal((app.match(/accessibilityLabel=\{openingDocumentWorkflow === 'forms'/g) || []).length, 1);
  assert.equal((app.match(/accessibilityLabel=\{openingDocumentWorkflow === 'listing'/g) || []).length, 1);
});

test('keeps prepared-document actions available after search', () => {
  const statusFilters = listHeader.indexOf('contentContainerStyle={styles.offerStatusFilters}');
  const preparedDocumentsAction = listHeader.indexOf('Review prepared documents');

  assert.ok(statusFilters >= 0);
  assert.ok(preparedDocumentsAction > statusFilters);
  assert.ok(listHeader.indexOf('Find a provider in the app') > preparedDocumentsAction);
  assert.match(app, /if \(partnerDirectoryOpen\) return <NativePartnerDirectoryScreen/);
  assert.match(listHeader, /Other agent tools: prepared documents and providers\./);
});
