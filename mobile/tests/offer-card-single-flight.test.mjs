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

test('signing-status refresh ignores duplicate taps until the request settles', () => {
  assert.match(offerCard, /const statusRefreshLock = useRef\(false\)/);
  assert.match(offerCard, /runSingleFlightAction\(statusRefreshLock, async \(\) => \{[\s\S]*?await onRefreshStatus\(offer\)/);
  assert.match(offerCard, /accessibilityState=\{\{ disabled: refreshing, busy: refreshing \}\} disabled=\{refreshing\}/);
});

test('opening a saved offer ignores duplicate taps and exposes its busy state', () => {
  assert.match(offerCard, /const offerOpenLock = useRef\(false\)/);
  assert.match(offerCard, /runSingleFlightAction\(offerOpenLock, async \(\) => \{[\s\S]*?await onOpenOffer\(offer\);[\s\S]*?setOpeningOffer\(false\);/);
  assert.match(offerCard, /accessibilityState=\{\{ disabled: openingOffer\|\|timelineAction.opening, busy: openingOffer \}\} disabled=\{openingOffer\|\|timelineAction.opening\} onPress=\{openSavedOffer\}/);
  assert.match(offerCard, /<Text accessibilityLiveRegion="polite"[^>]*>\{openingOffer \? 'Opening…' : 'Review offer in app'\}<\/Text>/);
});

test('reusing saved offer terms ignores duplicate taps and exposes its busy state', () => {
  assert.match(offerCard, /const termsReuseLock = useRef\(false\)/);
  assert.match(offerCard, /runSingleFlightAction\(termsReuseLock, async \(\) => \{[\s\S]*?await onReuseTerms\(offer\);[\s\S]*?setReusingTerms\(false\);/);
  assert.match(offerCard, /accessibilityState=\{\{ disabled: !savedOfferMutationsAllowed \|\| reusingTerms, busy: reusingTerms \}\} disabled=\{!savedOfferMutationsAllowed \|\| reusingTerms\} onPress=\{reuseSavedTerms\}/);
  assert.match(offerCard, /<Text accessibilityLiveRegion="polite"[^>]*>\{reusingTerms \? 'Opening…' : 'Start with these terms'\}<\/Text>/);
});

test('offer duplication holds its lock through confirmation and handoff', () => {
  assert.match(offerCard, /const duplicateOfferLock = useRef\(false\)/);
  assert.match(offerCard, /runSingleFlightAction\(duplicateOfferLock, async \(\) => \{[\s\S]*?await onDuplicateOffer\(offer\);[\s\S]*?setConfirmingDuplicate\(false\);/);
  assert.match(offerCard, /accessibilityState=\{\{ disabled: !savedOfferMutationsAllowed \|\| confirmingDuplicate, busy: confirmingDuplicate \}\} disabled=\{!savedOfferMutationsAllowed \|\| confirmingDuplicate\} onPress=\{confirmDuplicateOffer\}/);
  assert.match(appSource, /runConfirmedOfferDuplication\(/);
});

test('recent-activity loads ignore duplicate taps and preserve retry after failure', () => {
  assert.match(offerCard, /const activityLoadLock = useRef\(false\)/);
  assert.match(offerCard, /runSingleFlightAction\(activityLoadLock, async \(\) => \{[\s\S]*?await onLoadActivity\(offer, 0\)/);
  assert.match(offerCard, /setActivityError\(error\.message \|\| 'We couldn’t load this offer’s activity\. Try again\.'\)/);
  assert.match(offerCard, /if \(opening && !activityLoaded && !activityLoading\) void loadActivity\(\)/);
  assert.match(offerCard, /const loadMoreActivity = \(\) => runSingleFlightAction\(activityLoadLock/);
  assert.match(offerCard, /setActivityMoreError\(error\.message \|\| 'We couldn’t load older activity\. Try again\.'\)/);
});

test('successful recent-activity loads, refreshes, and pagination announce completion politely', () => {
  assert.match(offerCard, /setActivityAnnouncement\('Recent activity loaded\.'\)/);
  assert.match(offerCard, /setActivityAnnouncement\('Recent activity refreshed\.'\)/);
  assert.match(offerCard, /setActivityAnnouncement\('Older activity loaded\.'\)/);
  assert.match(offerCard, /<Text accessibilityLiveRegion="polite" style=\{styles\.activityMeta\}>\{activityAnnouncement\}<\/Text>/);
});

test('older activity waits for an in-flight refresh instead of silently dropping a tap', () => {
  assert.match(offerCard, /accessibilityLabel=\{activityRefreshing \? `Wait for activity refresh to finish for \$\{offerContext\}` : `\$\{activityMoreError \? 'Retry loading' : 'Load'\} older activity for \$\{offerContext\}`\}/);
  assert.match(offerCard, /accessibilityState=\{\{ disabled: activityLoadingMore \|\| activityRefreshing, busy: activityLoadingMore \}\} disabled=\{activityLoadingMore \|\| activityRefreshing\}/);
  assert.match(offerCard, /style=\{\[styles\.activityPageAction, \(activityLoadingMore \|\| activityRefreshing\) && styles\.disabled\]\}/);
  assert.match(offerCard, /activityRefreshing \? 'Wait for refresh…' : activityMoreError \? 'Try again' : 'Load older activity'/);
});
