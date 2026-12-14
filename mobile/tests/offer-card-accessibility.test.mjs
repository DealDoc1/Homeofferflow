import { HOME_OFFER_FLOW_COLORS } from '../src/theme/homeofferflow-colors.mjs';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const appPath = fileURLToPath(new URL('../App.jsx', import.meta.url));
const appSource = await readFile(appPath, 'utf8');
const offerCard = appSource.slice(
  appSource.indexOf('function OfferCard('),
  appSource.indexOf('function SignInScreen(')
);
const styleSheet = appSource.slice(appSource.indexOf('const styles = StyleSheet.create('));

function relativeLuminance(hexColor) {
  const channels = hexColor.slice(1).match(/.{2}/g).map((channel) => parseInt(channel, 16) / 255);
  const linear = channels.map((channel) => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

test('sign-in email placeholder meets normal-text contrast against its field', () => {
  const signIn = appSource.slice(appSource.indexOf('function SignInScreen('), appSource.indexOf('function WorkspaceScreen('));
  assert.match(signIn, /placeholder="you@example\.com" placeholderTextColor=\{colors\.muted\}/);
  const muted = HOME_OFFER_FLOW_COLORS.muted;
  const card = HOME_OFFER_FLOW_COLORS.card;
  assert.ok(muted && card, 'sign-in theme colors should remain explicit six-digit hex values');
  const values = [relativeLuminance(card), relativeLuminance(muted)].sort((a, b) => b - a);
  const contrast = (values[0] + 0.05) / (values[1] + 0.05);
  assert.ok(contrast >= 4.5, `placeholder contrast ${contrast.toFixed(2)}:1 is below 4.5:1`);
});

test('offer actions identify the property and buyers to screen readers', () => {
  assert.match(offerCard, /const offerAddress = displayOfferAddress\(offer\)/);
  assert.match(offerCard, /const offerContext = describeOfferForAccessibility\(offer, offerAddress\)/);
  assert.match(offerCard, /const primaryActionLabel = primaryOfferActionLabel\(offer\)/);
  assert.match(offerCard, /hasActiveDeliveryBounce\(offer\)/);
  assert.match(offerCard, /A signature invitation email bounced\. Review the recipient details in SignWell before following up\./);
  assert.match(offerCard, /accessibilityLabel=\{`Review saved offer for \$\{offerContext\} in the app`\}/);
  assert.match(offerCard, /accessibilityLabel=\{`Edit draft for \$\{offerContext\} in the app`\}/);
  assert.match(offerCard, /accessibilityHint=\{savedOfferMutationsAllowed \? 'Edit the buyer and price saved in this draft\. Update the property address in HomeOfferFlow\.' : 'Refresh your account before editing saved offer details\.'\}/);
  assert.match(offerCard, /accessibilityHint="Shows saved transaction details inside this app\."/);
  assert.match(offerCard, /<Text accessibilityLiveRegion="polite" style=\{styles\.smallActionText\}>\{openingOffer \? 'Opening…' : 'Review offer in app'\}<\/Text>/);
  assert.match(offerCard, /accessibilityLabel=\{`Start an offer using terms from \$\{offerContext\}`\}/);
  assert.match(offerCard, /accessibilityHint=\{savedOfferMutationsAllowed \? 'Starts a new offer in HomeOfferFlow using reusable terms\. Enter the new buyer and property; uploaded documents are not copied\.' : 'Refresh your account before reusing saved offer terms\.'\}/);
  assert.match(offerCard, /accessibilityLabel=\{`\$\{confirmingDuplicate \? 'Copying offer for' : 'Create a copy of the'\} \$\{offerContext\} offer`\}/);
  assert.match(offerCard, /<Text accessibilityLiveRegion="polite" style=\{styles\.smallActionText\}>\{confirmingDuplicate \? 'Copying…' : 'Duplicate offer'\}<\/Text>/);
  assert.match(offerCard, /accessibilityHint=\{savedOfferMutationsAllowed \? 'Creates a new draft with the current buyer, property, and price\. Uploaded documents and signing status are not copied\.' : 'Refresh your account before copying saved offer details\.'\}/);
  assert.match(offerCard, /accessibilityLabel=\{`\$\{refreshing \? 'Checking signing status for' : 'Refresh signing status for'\} \$\{offerContext\}`\}/);
  assert.match(offerCard, /accessibilityState=\{\{ disabled: refreshing, busy: refreshing \}\} disabled=\{refreshing\}/);
  assert.match(offerCard, /accessibilityLabel=\{`\$\{activityOpen \? 'Hide' : 'Show'\} recent activity for \$\{offerContext\}`\}/);
  assert.match(offerCard, /accessibilityLabel=\{`Retry recent activity for \$\{offerContext\}`\}/);
  assert.match(offerCard, /accessibilityHint="Loads the latest activity for this offer\."/);
  assert.match(offerCard, /<Text accessibilityLiveRegion="polite" style=\{styles\.refreshMessage\}>\{refreshMessage\}<\/Text>/);
  assert.match(offerCard, /setRefreshMessage\(describeSigningRefreshResult\(latestStatus\)\)/);
  assert.match(offerCard, /const canOpenCompletedPdf = status === 'Buyer Signatures Complete'/);
  assert.match(offerCard, /accessibilityLabel=\{`\$\{downloadingPdf \? 'Opening completed PDF for' : 'Open completed PDF for'\} \$\{offerContext\}`\}/);
  assert.match(offerCard, /Checks that every required signer has finished, then opens the signed offer PDF/);
  assert.match(offerCard, /View signed offer PDF/);
  assert.match(offerCard, /pdfMessage && <Text accessibilityLiveRegion="polite"/);
  assert.match(appSource, /new File\(Paths\.cache, 'homeofferflow-completed-offer\.pdf'\)/);
  assert.match(appSource, /openCompletedOfferPdfPreview\(/);
  assert.match(appSource, /canPreviewFile: file => nativePdfOutput\.available\(file,action\)/);
  assert.match(appSource, /completedOfferPdfCacheCleanupRef\.current = completedOfferPdfCacheCleanupRef\.current/);
  assert.match(appSource, /clearCompletedOfferPdfCache\(\(\) => new File\(Paths\.cache, 'homeofferflow-completed-offer\.pdf'\)\)/);
  assert.match(appSource, /if \(!await completedOfferPdfCacheCleanupRef\.current\)/);
  assert.match(offerCard, /<View accessibilityLiveRegion="polite" style=\{styles\.activityLoading\}>[\s\S]*Loading recent activity for \{offerContext\}/);
  assert.match(offerCard, /accessibilityLabel=\{activityRefreshing \? `Wait for activity refresh to finish for \$\{offerContext\}` : `\$\{activityMoreError \? 'Retry loading' : 'Load'\} older activity for \$\{offerContext\}`\}/);
  assert.match(offerCard, /accessibilityHint="Loads the next page of this offer’s activity\."/);
  assert.match(offerCard, /Loading older activity for \{offerContext\}/);
  assert.match(offerCard, /accessibilityLabel=\{`\$\{activityRefreshing \? 'Refreshing' : 'Refresh'\} recent activity for \$\{offerContext\}`\}/);
  assert.match(offerCard, /accessibilityState=\{\{ busy: activityRefreshing, disabled: activityRefreshing \|\| activityLoadingMore \}\} disabled=\{activityRefreshing \|\| activityLoadingMore\}/);
  assert.match(offerCard, /setActivity\(current => mergeOfferActivityEvents\(current, page\.events\)\)/);
  assert.match(offerCard, /Showing the activity already loaded/);
  assert.match(offerCard, /activityRefreshError && <Text accessibilityLiveRegion="polite"/);
});

test('retry actions identify the failed account section or offer to screen readers', () => {
  for (const label of [
    'Retry agent workspace refresh',
    'Retry agent workspace load',
    'Retry loading older offers'
  ]) {
    assert.ok(appSource.includes(`accessibilityLabel="${label}"`), `${label} needs a contextual accessible name`);
  }
  assert.ok(appSource.includes('accessibilityLabel="Refresh saved IABS"'));
  assert.match(appSource, /accessibilityLabel=\{retryingWorkspace \? 'Checking plan and access status' : 'Retry plan and access status'\}/);
  assert.match(appSource, /accessibilityLabel="Retry loading older offers" accessibilityHint="Loads the next page of saved offers\."/);
});

test('common agent actions have 48-point touch targets and profile avatar sizing stays intentional', () => {
  for (const styleName of ['offerOpenAction', 'activityToggle', 'activityPageAction', 'smallAction', 'startOfferButton', 'startOfferSecondaryButton', 'draftEditorPrimaryButton', 'draftEditorSecondaryButton', 'agentOnboardingButton', 'iabsWebAction', 'revokeSessionsButton', 'tab', 'staleWorkspaceAction', 'profilePolicyLink', 'offerSearchClear', 'offerStatusFilter', 'loadMoreOffersButton']) {
    const style = styleSheet.match(new RegExp(`${styleName}: \\{([^}]*)\\}`))?.[1] || '';
    assert.match(style, /minHeight: (48|52)/, `${styleName} should have at least a 48-point minimum height`);
  }
  assert.match(styleSheet, /avatar: \{[^}]*height: 54, width: 54/);
});

test('the paginated offers tab does not present the loaded-page count as an account total', () => {
  const tabBarStart = appSource.indexOf('<View accessibilityRole="tablist" accessibilityLabel="Agent workspace sections" style={styles.tabBar}>');
  const tabBar = appSource.slice(tabBarStart, appSource.indexOf("{workspaceLoadState === 'stale'", tabBarStart));
  assert.match(tabBar, /\['offers', 'Offers'\]/);
  assert.doesNotMatch(tabBar, /workspace\.offers\.length/);
});

test('native drafts have a clear create, edit, save, and web continuation path', () => {
  assert.match(appSource, /accessibilityLabel="Create an offer draft in the app" accessibilityHint="Save a buyer and optional price, then add the property and continue the interview in HomeOfferFlow\."/);
  assert.match(appSource, /Property address: \$\{offer\?\.property_address \|\| 'Add this in HomeOfferFlow'\}/);
  assert.match(appSource, /accessibilityLabel="Buyer name"/);
  assert.match(appSource, /accessibilityLabel="Offer price in US dollars, optional"/);
  assert.match(appSource, /onFocus=\{\(\) => setOfferPrice\(\(value\) => unformatDraftPriceForEntry\(value\)\)\}/);
  assert.match(appSource, /onBlur=\{\(\) => setOfferPrice\(\(value\) => formatDraftPriceForEntry\(value\)\)\}/);
  assert.match(appSource, /placeholder="e\.g\. 425,000"/);
  assert.match(appSource, /Add or confirm the property address in HomeOfferFlow, where Google address suggestions are available\./);
  assert.match(appSource, /<Text style=\{styles\.primaryButtonText\}>Save draft<\/Text>/);
  assert.match(appSource, /accessibilityLabel=\{continuation\.buttonLabel\}[\s\S]*?<Text style=\{styles\.primaryButtonText\}>\{continuation\.buttonLabel\}<\/Text>/);
  assert.match(appSource, /This draft changed after you opened it\. Your changes were not saved/);
  assert.match(appSource, /expectedLastUpdated: offer\?\.id \? \(offer\.last_updated \?\? null\) : undefined/);
  assert.match(appSource, /This offer is already prepared/);
});

test('native quick-draft keyboard advances through both buyer names to price and dismisses on done', () => {
  const editorStart = appSource.indexOf('function OfferDraftEditor(');
  const editorEnd = appSource.indexOf('function LoadMoreOffersControl(', editorStart);
  const editor = appSource.slice(editorStart, editorEnd);
  const buyerField = editor.split('\n').find((line) => line.includes('accessibilityLabel="Buyer name"')) || '';
  const coBuyerField = editor.split('\n').find((line) => line.includes('accessibilityLabel="Co-buyer name, optional"')) || '';
  const priceField = editor.split('\n').find((line) => line.includes('accessibilityLabel="Offer price in US dollars, optional"')) || '';
  assert.match(editor, /const coBuyerInputRef = useRef\(null\)/);
  assert.match(editor, /const offerPriceInputRef = useRef\(null\)/);
  assert.match(buyerField, /returnKeyType="next"/);
  assert.match(buyerField, /onSubmitEditing=\{\(\) => coBuyerInputRef\.current\?\.focus\(\)\}/);
  assert.match(coBuyerField, /ref=\{coBuyerInputRef\}/);
  assert.match(coBuyerField, /onSubmitEditing=\{\(\) => offerPriceInputRef\.current\?\.focus\(\)\}/);
  assert.match(priceField, /ref=\{offerPriceInputRef\}/);
  assert.match(priceField, /returnKeyType="done"/);
  assert.match(priceField, /onSubmitEditing=\{\(\) => Keyboard\.dismiss\(\)\}/);
});

test('saving a quick draft dismisses the keyboard before showing progress or errors', () => {
  const editorStart = appSource.indexOf('function OfferDraftEditor(');
  const editorEnd = appSource.indexOf('\nfunction LoadMoreOffersControl', editorStart);
  const editor = appSource.slice(editorStart, editorEnd);
  const saveStart = editor.indexOf('const save = () => runSingleFlightAction');
  const saveEnd = editor.indexOf('\n\n  return (', saveStart);
  const saveAction = editor.slice(saveStart, saveEnd);
  assert.match(saveAction, /if \(offer\?\.id && !savedOfferMutationsAllowed\) return;\s*Keyboard\.dismiss\(\);\s*setBusy\(true\)/);
});

test('offer search explains its loaded and older-history scope with accessible controls', () => {
  assert.match(appSource, /accessibilityLabel="Search saved offers by buyer or co-buyer, property, price, status, or saved date"/);
  assert.match(appSource, /placeholder="Search buyer, property, price, status, or saved date"/);
  assert.match(appSource, /Press Search to include older saved offers/);
  assert.match(appSource, /accessibilityLabel=\{offerStatusFilter !== 'all' \? 'Clear offer search and status filter' : 'Clear offer search'\}/);
  assert.match(appSource, /offerStatusFilter !== 'all' \? 'Clear filters' : 'Clear'/);
  assert.match(appSource, /onPress=\{clearOfferFilters\}/);
  assert.match(appSource, /filterRecentOffers\(displayOffers, offerSearch, offerStatusFilter\)/);
  assert.match(appSource, /onSubmitEditing=\{submitOfferSearch\}/);
  assert.match(appSource, /onSearchOlderOffers=\{searchOlderOffers\}/);
  assert.match(appSource, /OFFER_STATUS_FILTERS\.map\(/);
  assert.match(appSource, /accessibilityLabel={`Filter offers: \$\{filter\.label\}`}/);
  assert.match(appSource, /accessibilityState=\{\{ selected \}\}/);
  assert.match(appSource, /describeOfferSearchEmptyTitle\(completedOlderSearch\)/);
  assert.match(appSource, /Load older offers/);
  assert.match(appSource, /accessibilityHint="Loads the next page of your saved offers\."/);
});

test('offer cards identify a co-buyer returned by the narrow workspace projection', () => {
  assert.match(offerCard, /offer\.buyer2_name && <Text style=\{styles\.offerCoBuyer\}>Co-buyer: \{offer\.buyer2_name\}<\/Text>/);
});

test('empty filtered offer lists expose older-page loading and recovery beside the message', () => {
  const emptyStateStart = appSource.indexOf('ListEmptyComponent={workspace.offers.length ? (');
  const footerStart = appSource.indexOf('ListFooterComponent=', emptyStateStart);
  const emptyState = appSource.slice(emptyStateStart, footerStart);
  assert.match(emptyState, /<LoadMoreOffersControl loading=\{loadingMoreOffers\} error=\{moreOffersError\} onPress=\{onLoadMoreOffers\} \/>/);
  assert.match(emptyState, /workspace\.hasMoreOffers \|\| moreOffersError/);
  assert.match(appSource, /function LoadMoreOffersControl\(\{ loading, error, onPress \}\)/);
  assert.match(appSource, /ListFooterComponent=\{visibleOffers\.length > 0 && !loading/);
  assert.match(appSource, /accessibilityLabel="Retry loading older offers"/);
  assert.match(appSource, /accessibilityLiveRegion="polite" style=\{styles\.loadMoreOffersProgress\}/);
});

test('empty filtered offer list clears search and status together in one accessible action', () => {
  const emptyStateStart = appSource.indexOf('ListEmptyComponent={workspace.offers.length ? (');
  const footerStart = appSource.indexOf('ListFooterComponent=', emptyStateStart);
  const emptyState = appSource.slice(emptyStateStart, footerStart);
  assert.match(emptyState, /accessibilityLabel="Clear offer search and status filter"/);
  assert.match(emptyState, /accessibilityHint="Shows all offers currently loaded in your workspace\."/);
  assert.match(emptyState, /onPress=\{clearOfferFilters\}/);
  assert.match(emptyState, /!completedOlderSearch && \(workspace\.hasMoreOffers \|\| moreOffersError\)/);
  assert.match(emptyState, /Clear filters/);
  assert.match(emptyState, /clear filters, or load older offers/);
  assert.match(styleSheet, /emptyFilterReset: \{[^}]*minHeight: 48/);
});

test('first-use empty offers state includes drafts saved in the app', () => {
  assert.match(appSource, /getEmptyOffersCopy\(workspaceLoadState\)/);
  assert.match(appSource, /emptyOffersCopy\.title/);
  assert.match(appSource, /emptyOffersCopy\.message/);
  assert.doesNotMatch(appSource, /create in HomeOfferFlow/);
});

test('full-offer onboarding action announces the web transaction handoff', () => {
  const action = appSource.match(/<Pressable accessibilityRole="button" accessibilityLabel=\{startingOffer \? 'Opening offer interview' : 'Start a full offer in HomeOfferFlow'\}[\s\S]*?onPress=\{openOfferStarter\}[^>]*>\s*<Text[^>]*>\{startingOffer \? 'Opening…' : 'Start an offer'\}<\/Text>/)?.[0] || '';
  assert.ok(action, 'the full-offer action retains its visible label and start handler');
  assert.match(action, /accessibilityHint="Opens HomeOfferFlow so you can choose a transaction and complete the offer interview\."/);
});

test('account changes remount the workspace and clear prior in-memory offer context', () => {
  assert.match(appSource, /<WorkspaceScreen key=\{session\.user\.id\} session=\{session\}/);
});
