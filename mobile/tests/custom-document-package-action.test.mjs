import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const appSource = await readFile(fileURLToPath(new URL('../App.jsx', import.meta.url)), 'utf8');

test('document actions share a single-flight lock and announce their opening state', () => {
  assert.match(appSource, /const \[openingDocumentWorkflow, setOpeningDocumentWorkflow\] = useState\(''\);/);
  assert.match(appSource, /const documentWorkflowOpenLockRef = useRef\(false\);/);
  assert.match(appSource, /const openGuidedForms = \(\) => runSingleFlightAction\(documentWorkflowOpenLockRef, async \(\) => \{[\s\S]*?await onOpenGuidedForms\(\);[\s\S]*?setOpeningDocumentWorkflow\(''\);/);
  assert.match(appSource, /(?:return )?runSingleFlightAction\(documentWorkflowOpenLockRef, async \(\) => \{[\s\S]*?await onOpenRepresentation\(\);[\s\S]*?setOpeningDocumentWorkflow\(''\);/);
  assert.match(appSource, /accessibilityState=\{\{ disabled: Boolean\(openingDocumentWorkflow\), busy: openingDocumentWorkflow === 'forms' \}\} disabled=\{Boolean\(openingDocumentWorkflow\)\} onPress=\{openGuidedForms\}/);
  assert.match(appSource, /accessibilityLiveRegion="polite" style=\{styles\.packetActionText\}>\{openingDocumentWorkflow === 'forms' \? 'Opening…' : 'Guided Forms'\}/);
});

test('representation shortcut opens buyer and tenant choices natively without a redundant role dialog', () => {
  assert.match(appSource, /Prepare a buyer or tenant representation agreement/);
  assert.match(appSource, /'Representation'/);
  assert.match(appSource, /onPress=\{openRepresentation\}/);
  assert.match(appSource, /Choose a short or long buyer or tenant agreement, then prepare and review the packet inside the app\./);
  assert.match(appSource, /onOpenRepresentation=\{openRepresentation\}/);
  assert.doesNotMatch(appSource, /openRepresentationPackageInWebWorkspace|representationChoiceOpenRef|chooseRepresentation|Buyer or seller/);
});

test('listing shortcut opens native sale and lease choices without a redundant browser handoff', () => {
  assert.match(appSource, /await onOpenListingTools\(\);/);
  assert.match(appSource, /Open seller or landlord listing tools/);
  assert.match(appSource, /Choose a sale or lease listing, then prepare and review its packet inside the app\./);
  assert.match(appSource, /onOpenListingTools=\{openListingTools\}/);
  assert.doesNotMatch(appSource, /listingChoiceOpenRef|chooseListingTools|openListingToolsInWebWorkspace/);
});

test('prepared documents open a native list and keep PDF access in the app', () => {
  assert.match(appSource, /const openPreparedDocuments = \(\) => setPreparedDocumentsOpen\(true\);/);
  assert.match(appSource, /accessibilityLabel="Review prepared documents in the app"/);
  assert.match(appSource, /if \(preparedDocumentsOpen\) return <PreparedDocumentsScreen/);
  assert.match(appSource, /onLoadPreparedDocuments=\{loadPreparedDocuments\}/);
  assert.match(appSource, /onOpenPreparedDocumentPdf=\{openPreparedDocumentPdf\}/);
  assert.doesNotMatch(appSource, /openPreparedDocumentsInWebWorkspace/);
});

test('persistent document actions fit two across on a 320-point phone', () => {
  const dockStyle = appSource.match(/packetActionDock:\s*\{([^}]+)\}/)?.[1] || '';
  const buttonStyle = appSource.match(/packetActionButton:\s*\{([^}]+)\}/)?.[1] || '';
  const horizontalPadding = Number(dockStyle.match(/paddingHorizontal:\s*(\d+)/)?.[1]);
  const gap = Number(dockStyle.match(/gap:\s*(\d+)/)?.[1]);
  const minimumButtonWidth = Number(buttonStyle.match(/minWidth:\s*(\d+)/)?.[1]);
  assert.ok(Number.isFinite(horizontalPadding) && Number.isFinite(gap) && Number.isFinite(minimumButtonWidth));
  const widthBetweenButtonsAt320 = (320 - horizontalPadding * 2 - gap) / 2;
  assert.ok(
    minimumButtonWidth <= widthBetweenButtonsAt320,
    `minimum button width ${minimumButtonWidth} exceeds ${widthBetweenButtonsAt320.toFixed(1)} points available per button at 320 points`,
  );
});
