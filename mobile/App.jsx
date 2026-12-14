import {createNativeApplePendingRecovery} from './src/billing/apple-pending-recovery-native.mjs';
import {runApplePendingRecoveryAction} from './src/billing/apple-pending-recovery-action.mjs';
import {loadApplePlanOptions} from './src/billing/apple-store-plans.mjs';
import {loadAppleStorePlanPrices} from './src/billing/apple-store-native.mjs';
import {createApplePlansCard} from './src/billing/apple-plans-card.mjs';
import {loadGooglePlanOptions} from './src/billing/google-play-plans.mjs';
import {loadGooglePlayPlanPrices} from './src/billing/google-play-native.mjs';
import {createGooglePlansCard} from './src/billing/google-plans-card.mjs';
import {recoverGooglePurchase} from './src/api/google-purchase-recovery.mjs';
import {createGoogleRecoveryCard} from './src/billing/google-recovery-card.mjs';
import {loadNativePurchaseEligibility} from './src/api/native-purchase-eligibility.mjs';
import {recoverApplePurchase} from './src/api/apple-purchase-recovery.mjs';
import {createAppleRecoveryCard} from './src/billing/apple-recovery-card.mjs';
import {loadBillingCancellation,confirmBillingCancellation} from './src/api/billing-cancellation.mjs';
import {createBillingCancellationCard} from './src/billing/billing-cancellation-card.mjs';
import {downloadBillingInvoicePdf} from './src/api/billing-invoice-pdf.mjs';
import {createBillingInvoiceDocuments} from './src/billing/billing-invoice-documents.mjs';
import {loadBillingHistory} from './src/api/billing-history.mjs';
import {createBillingHistoryCard} from './src/billing/billing-history-card.mjs';
import {loadPacketUsage} from './src/api/packet-usage.mjs';
import {createPacketUsageCard} from './src/data/packet-usage-card.mjs';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  ActivityIndicator,
  AccessibilityInfo,
  AppState,
  BackHandler,
  FlatList,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View
} from 'react-native';
import * as Linking from 'expo-linking';
import {uuid} from 'expo-modules-core';
import * as SecureStore from 'expo-secure-store';
import * as Crypto from 'expo-crypto';
import * as ScreenCapture from 'expo-screen-capture';
import { Directory, File, Paths } from 'expo-file-system';
import * as DocumentPicker from 'expo-document-picker';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import DateTimePicker from '@react-native-community/datetimepicker';
import {createNativeDateInput} from './src/representation/native-date-input.mjs';
import {createContractReviewApi} from './src/contract-review/contract-review-api.mjs';
import {createContractTermScoreApi} from './src/contract-review/contract-offer-terms.mjs';
import {createContractReviewModel} from './src/contract-review/contract-review-model.mjs';
import {createContractReviewScreen} from './src/contract-review/contract-review-screen.mjs';
import {createNativeContractPdf} from './src/contract-review/native-contract-pdf.mjs';
import {createNativePdfOutput} from './src/api/native-pdf-output.mjs';
import { completeAgentMagicLink, GENERIC_SIGN_IN_RESPONSE, isValidAgentEmail } from './src/auth/magic-link.mjs';
import { addSignInResendCooldown, getSignInResendCooldownSeconds } from './src/auth/sign-in-cooldown.mjs';
import { scheduleAuthStartupFallback } from './src/auth/auth-startup-deadline.mjs';
import { createAuthSessionRestoreGate } from './src/auth/session-restore-gate.mjs';
import { createAuthRedirectUrl, supabase } from './src/auth/supabase.mjs';
import { runSessionAction, SESSION_ACTION_UNCONFIRMED_MESSAGE, signOutEverywhere, signOutThisDevice } from './src/auth/session-actions.mjs';
import { createAccountRequestGate, createRequestCoalescer } from './src/data/account-request-gate.mjs';
import { mergeProfileForCurrentAccount, saveProfileForCurrentAccount } from './src/data/account-scoped-profile-save.mjs';
import { runSingleFlightAction } from './src/data/single-flight-action.mjs';
import { runConfirmedOfferDuplication } from './src/data/confirmed-offer-duplication.mjs';
import {captureOfferProfileDefaults} from './src/data/offer-profile-defaults.mjs';
import { canMutateSavedOffer } from './src/data/saved-offer-mutation-policy.mjs';
import { getEmptyOffersCopy } from './src/data/empty-offers-copy.mjs';
import { describeMissingProfessionalProfileFields, describeProfessionalProfileSaveError, getProfessionalProfileDisplay, getProfessionalProfileSetup, hasProfessionalProfileChanges, shouldPromptProfessionalProfileCompletion } from './src/data/professional-profile-setup.mjs';
import { describeOfferForAccessibility } from './src/data/offer-accessibility-context.mjs';
import { resetOfferFiltersAndReturnFocus } from './src/data/offer-filter-reset.mjs';
import { describeSigningRefreshResult } from './src/data/signing-refresh-message.mjs';
import { draftSaveAuthenticationFeedback } from './src/data/draft-save-feedback.mjs';
import { requestOfferDraftClose } from './src/data/draft-close-confirmation.mjs';
import {createNativeSupportBindings} from './src/support/native-support-bindings.mjs';
import { formatWorkspaceRefreshTime, getWorkspaceLoadAnnouncement, getWorkspaceLoadState } from './src/data/workspace-load-state.mjs';
import { describeCompleteOfferSearchResults, describeOfferSearchEmptyTitle, describeOfferSearchResults, filterRecentOffers, hasOfferSearchTokens, mergeOfferSearchMatches, OFFER_STATUS_FILTERS, updateOfferSearchMatch } from './src/data/offer-search.mjs';
import { appendOfferPageForAccount, displayOfferAddress, displayOfferDate, displayOfferPrice, displayOfferStatus, displaySubscriptionAccess, displaySubscriptionPlan, hasActiveDeliveryBounce, loadAgentWorkspace, loadMoreAgentOffers, loadOfferActivityPage, mergeOfferActivityEvents, offerStatusTone, primaryOfferActionLabel, retainWorkspaceSnapshotsOnPartialFailure, searchAgentOffers, shouldDisplaySubscriptionPlan } from './src/data/agent-workspace.mjs';
import { downloadCompletedOfferPdf, refreshOfferSignatureStatus } from './src/api/signing-status.mjs';
import { saveAgentProfessionalProfile } from './src/api/agent-profile.mjs';
import { clearCompletedOfferPdfCache, openCompletedOfferPdf as openCompletedOfferPdfPreview } from './src/api/completed-offer-pdf-preview.mjs';
import { createDraftRequestId, formatDraftPriceForEntry, MAX_BUYER_NAME_LENGTH, saveOfferDraftWithSessionRefresh, unformatDraftPriceForEntry } from './src/api/offer-drafts.mjs';
import { quickDraftContinuation } from './src/data/quick-draft-continuation.mjs';
import { loadIabsProfile, uploadIabsProfile, removeIabsProfile, downloadIabsProfile, validateIabsSelection, IABS_MAX_BYTES } from './src/api/iabs-profile.mjs';
import {createNativePolicyScreen} from './src/policies/native-policy-screen.mjs';
import { openAccountDeletionRequest } from './src/navigation/account-deletion-request-link.mjs';
import {createNativeSignInHelpScreen} from './src/help/native-sign-in-help-screen.mjs';
import {createNativeAuthEntry} from './src/auth/native-auth-entry.mjs';
import {createNativeRegistrationScreen} from './src/auth/native-registration-screen.mjs';
import { openHomeOfferFlowWebFallback } from './src/navigation/open-homeofferflow-web-fallback.mjs';
import { createWorkspaceReturnRefreshGate } from './src/navigation/workspace-return-refresh.mjs';
import { disableWorkspaceCaptureProtection, enableWorkspaceCaptureProtection } from './src/privacy/app-switcher-protection.mjs';
import { SAMPLE_WORKSPACE_OFFERS } from './src/data/sample-workspace.mjs';
import { HOME_OFFER_FLOW_COLORS as colors } from './src/theme/homeofferflow-colors.mjs';
import {createSubscriptionDateDetails} from './src/data/subscription-dates.mjs';
import {loadCompletionPartner,openCompletionPartnerContact} from './src/partners/completion-partner.mjs';
import {loadPartnerDirectory} from './src/partners/partner-directory.mjs';
import {createPartnerDirectoryScreen} from './src/partners/partner-directory-screen.mjs';
import {createCompletionPartnerPanel} from './src/partners/completion-partner-screen.mjs';
import {createNativeContractCalendar} from './src/api/native-contract-calendar.mjs';
import {loadContractTimeline,saveContractTimeline} from './src/api/contract-timeline.mjs';
import {createContractTimelineModel} from './src/data/contract-timeline.mjs';
import {createContractTimelineScreen} from './src/data/contract-timeline-screen.mjs';
import { loadAgentOfferDetail } from './src/api/offer-details.mjs';
import { createOfferReviewRequestGate } from './src/data/offer-review-request.mjs';
import { createNativeOfferDuplicator, duplicateAgentOffer } from './src/api/offer-duplication.mjs';
import { loadPreparedDocuments as loadPreparedDocumentPage, downloadPreparedDocumentPdf, filterPreparedDocuments } from './src/api/prepared-documents.mjs';
import {downloadUnsignedOfferPacket} from './src/api/packet-recovery.mjs';
import {createNativeOfferInterviewRuntime} from './src/interview/native-offer-interview-runtime.mjs';
import {createOfferDocumentPicker} from './src/interview/native-offer-document-picker.mjs';
import {createOfferAttachmentPreview} from './src/interview/native-offer-attachment-preview.mjs';
import {createOfferInterviewScreen} from './src/interview/offer-interview-screen.mjs';
import {createOfferInterviewWorkspace} from './src/interview/offer-interview-workspace.mjs';
import {createOfferPacketReviewScreen} from './src/interview/offer-packet-review-screen.mjs';
import {createNativeOfferFlow} from './src/interview/native-offer-flow.mjs';
import {createSavedDisclosureChoiceScreen} from './src/interview/saved-disclosure-choice-screen.mjs';
import {createNativeOfferFlowScreen} from './src/interview/native-offer-flow-screen.mjs';
import {createNativeRepresentationBindings} from './src/representation/native-representation-bindings.mjs';
import {createNativeListingBindings} from './src/listing/native-listing-bindings.mjs';
import {STANDALONE_FORM_CODES} from './src/api/standalone-form-drafts.mjs';
import {createNativeAmendmentBindings} from './src/amendment/native-amendment-bindings.mjs';
import {createAmendmentEntry,loadAmendmentEntryAvailability} from './src/amendment/amendment-entry.mjs';
import {loadNativeAmendmentAvailability} from './src/api/amendment-delivery.mjs';
import {createNativeConsumerBindings} from './src/consumer/native-consumer-bindings.mjs';
import {createNativePackageBindings} from './src/packages/native-package-bindings.mjs';
import {createNativePackagePdfPreview} from './src/packages/native-package-pdf-preview.mjs';
import {createNativeDisclosureRuntime} from './src/disclosure/native-disclosure-runtime.mjs';
import {createDisclosureWorkspace} from './src/disclosure/disclosure-workspace.mjs';
import {createDisclosureWorkspaceScreen} from './src/disclosure/disclosure-workspace-screen.mjs';




const SubscriptionDateDetails=createSubscriptionDateDetails({React,Text,style:{fontSize:14,lineHeight:21,color:colors.muted,marginTop:10}});
const nativeOfferAttachmentPreview = createOfferAttachmentPreview({File,Paths});
const nativePdfOutput=createNativePdfOutput({File,Print,Sharing});
const nativeContractCalendar=createNativeContractCalendar({File,Paths,Sharing});
const nativeOfferPacketPreview = createOfferAttachmentPreview({File,Paths,packet:true,output:nativePdfOutput});
const nativeOfferRuntime = createNativeOfferInterviewRuntime({client:supabase,secureStore:SecureStore,createRequestId:createDraftRequestId,
  documentPicker:createOfferDocumentPicker({DocumentPicker,File,Directory,Paths}),
  attachmentPreview:nativeOfferAttachmentPreview,packetPreview:nativeOfferPacketPreview});
const NativePartnerDirectoryScreen=createPartnerDirectoryScreen({React,SafeAreaView,ScrollView,View,Text,TextInput,Pressable,Image,ActivityIndicator,BackHandler,colors,loadDirectory:loadPartnerDirectory,openContact:(partner,kind)=>openCompletionPartnerContact(partner,kind,{openURL:url=>Linking.openURL(url)})});
const CompletionPartnerPanel=createCompletionPartnerPanel({React,View,Text,Pressable,Image,colors,loadPartner:loadCompletionPartner,openContact:(partner,kind)=>openCompletionPartnerContact(partner,kind,{openURL:url=>Linking.openURL(url)})});
const NativeOfferDateInput=createNativeDateInput({React,View,Text,Pressable,Modal,DateTimePicker,Platform,colors});
const NativeOfferInterviewScreen=createOfferInterviewScreen({React,SafeAreaView,View,Text,TextInput,Pressable,ScrollView,Alert,BackHandler,Keyboard,DateInput:NativeOfferDateInput,colors});
const NativeOfferInterviewWorkspace=createOfferInterviewWorkspace({React,SafeAreaView,View,Text,Pressable,ActivityIndicator,OfferInterviewScreen:NativeOfferInterviewScreen,colors});
const NativePacketReviewScreen=createOfferPacketReviewScreen({React,SafeAreaView,ScrollView,View,Text,Pressable,colors});
const NativeSavedDisclosureChoiceScreen=createSavedDisclosureChoiceScreen({React,SafeAreaView,ScrollView,View,Text,Pressable,colors});
const NativeOfferFlowScreen=createNativeOfferFlowScreen({React,OfferInterviewWorkspace:NativeOfferInterviewWorkspace,PacketReviewScreen:NativePacketReviewScreen,OfferReviewScreen,SavedDisclosureChoiceScreen:NativeSavedDisclosureChoiceScreen,BackHandler});

// Shares the serialized private packet viewer and account epoch with offers.
// This dependency graph requires a new binary, never an OTA into TestFlight 4.
const nativeRepresentation = createNativeRepresentationBindings({React,SafeAreaView,ScrollView,View,Text,TextInput,Pressable,Modal,Platform,BackHandler,Alert,ActivityIndicator,colors,CompletionPartnerPanel,client:supabase,secureStore:SecureStore,addressRuntime:nativeOfferRuntime});
const NativeRepresentationWorkspace = nativeRepresentation.Workspace;
const NativePolicyScreen=createNativePolicyScreen({React,SafeAreaView,ScrollView,View,Text,Pressable,colors});
const NativeRegistrationScreen=createNativeRegistrationScreen({React,SafeAreaView,ScrollView,View,Text,TextInput,Pressable,ActivityIndicator,KeyboardAvoidingView,Platform,Keyboard,colors});
const NativeSignInHelpScreen=createNativeSignInHelpScreen({React,SafeAreaView,ScrollView,View,Text,Pressable,colors});
const nativeListing = createNativeListingBindings({React,SafeAreaView,ScrollView,View,Text,TextInput,Pressable,Modal,Platform,BackHandler,Alert,ActivityIndicator,colors,CompletionPartnerPanel});
const nativeListingRuntime = nativeListing.createRuntime({client:supabase,secureStore:SecureStore,addressRuntime:nativeOfferRuntime});
const NativeListingWorkspace = nativeListing.Workspace;
const nativeConsumer=createNativeConsumerBindings({React,SafeAreaView,ScrollView,View,Text,TextInput,Pressable,Modal,Platform,BackHandler,Alert,Keyboard,ActivityIndicator,colors});
const nativeConsumerRuntime=nativeConsumer.createRuntime({client:supabase,secureStore:SecureStore,addressRuntime:nativeOfferRuntime});
const NativeContractTimelineScreen=createContractTimelineScreen({React,SafeAreaView,ScrollView,View,Text,TextInput,Pressable,BackHandler,Alert,colors,DateInput:nativeConsumer.DateInput});
const nativeAmendment=createNativeAmendmentBindings({React,SafeAreaView,ScrollView,View,Text,TextInput,Pressable,BackHandler,Alert,Keyboard,ActivityIndicator,colors,uuid,DateInput:nativeConsumer.DateInput,AddressInput:nativeConsumer.AddressInput});
const nativeAmendmentRuntime=nativeAmendment.createRuntime({client:supabase,secureStore:SecureStore,addressRuntime:nativeOfferRuntime});
const nativePackagePdfPreview=createNativePackagePdfPreview({File,Paths,output:nativePdfOutput});
const nativeBillingPdfPreview=createNativePackagePdfPreview({File,Paths,output:nativePdfOutput,fileName:'homeofferflow-invoice.pdf'});
const nativeBillingDocuments=createBillingInvoiceDocuments({preview:nativeBillingPdfPreview});
const nativeDisclosureRuntime=createNativeDisclosureRuntime({client:supabase,secureStore:SecureStore,uuid,addressRuntime:nativeOfferRuntime,pdfPreview:nativePackagePdfPreview});
const NativeDisclosureWorkspace=createDisclosureWorkspaceScreen({React,SafeAreaView,ScrollView,View,Text,TextInput,Pressable,ActivityIndicator,BackHandler,Alert,Keyboard,colors,
  AddressInput:nativeListing.AddressInput,DateInput:nativeListing.DateInput});
const nativePackages=createNativePackageBindings({React,SafeAreaView,ScrollView,View,Text,TextInput,Pressable,BackHandler,Alert,ActivityIndicator,colors,
  client:supabase,secureStore:SecureStore,uuid,addressRuntime:nativeOfferRuntime,pdfPreview:nativePackagePdfPreview,
  RepresentationWorkspace:NativeRepresentationWorkspace,ListingWorkspace:NativeListingWorkspace,ConsumerWorkspace:nativeConsumer.Workspace,DisclosureWorkspace:NativeDisclosureWorkspace,
  createDisclosureWorkspace:options=>createDisclosureWorkspace({...options,runtime:nativeDisclosureRuntime,isVisible:()=>AppState.currentState==='active'})});
const nativePackageForms=nativePackages.createFormRuntime({representationRuntime:nativeRepresentation.runtime,listingRuntime:nativeListingRuntime,consumerRuntime:nativeConsumerRuntime});
const NativePackageHub=nativePackages.Hub;
const contractReviewApi=createContractReviewApi({client:supabase,digest:bytes=>Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256,bytes)});
const contractTermScoreApi=createContractTermScoreApi({client:supabase});
const nativeContractPdf=createNativeContractPdf({File,Directory,Paths,DocumentPicker});
const NativeContractReviewScreen=createContractReviewScreen({React,SafeAreaView,ScrollView,View,Text,TextInput,DateInput:NativeOfferDateInput,Pressable,ActivityIndicator,BackHandler,Alert,colors});
const clearNativeDocumentCaches=async()=>{const results=await Promise.all([nativeOfferRuntime.clearDocumentCaches(),nativePackagePdfPreview.clear(),nativeContractPdf.clear(),nativeContractCalendar.clear(),nativeBillingDocuments.clearAll()]);return results.every(value=>value===true);};
const nativeSupport=createNativeSupportBindings({React,SafeAreaView,ScrollView,View,Text,TextInput,Pressable,ActivityIndicator,Alert,KeyboardAvoidingView,Platform,colors,client:supabase,secureStore:SecureStore});
const NativeSupportScreen=nativeSupport.Screen;

const copyStorageOptions = { keychainService: 'homeofferflow.copy-requests', keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };
const nativeOfferDuplicator = createNativeOfferDuplicator({
  storage: {
    getItem: key => SecureStore.getItemAsync(key, copyStorageOptions),
    setItem: (key, value) => SecureStore.setItemAsync(key, value, copyStorageOptions),
    removeItem: key => SecureStore.deleteItemAsync(key, copyStorageOptions)
  },
  createRequestId: createDraftRequestId,
  copyOffer: (userId, offerId, requestId) => duplicateAgentOffer(supabase, userId, offerId, requestId)
});

function statusColor(status) {
  const tone = offerStatusTone(status);
  if (tone === 'success') return { color: colors.green, backgroundColor: colors.paleGreen };
  if (tone === 'issue') return { color: colors.red, backgroundColor: colors.paleRed };
  if (tone === 'pending') return { color: colors.blue, backgroundColor: colors.paleBlue };
  return { color: colors.muted, backgroundColor: colors.paper };
}

function OfferCard({ offer, onRefreshStatus, onDownloadCompletedPdf, onLoadActivity, onOpenOffer, onOpenContractTimeline, onReuseTerms, onDuplicateOffer, onEditDraft, savedOfferMutationsAllowed }) {
  const [refreshing, setRefreshing] = useState(false);
  const [refreshMessage, setRefreshMessage] = useState('');
  const [openingOffer, setOpeningOffer] = useState(false);
  const [reusingTerms, setReusingTerms] = useState(false);
  const [confirmingDuplicate, setConfirmingDuplicate] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [pdfMessage, setPdfMessage] = useState('');
  const statusRefreshLock = useRef(false);
  const offerOpenLock = useRef(false);
  const termsReuseLock = useRef(false);
  const duplicateOfferLock = useRef(false);
  const completedPdfLock = useRef(false);
  const activityLoadLock = useRef(false);
  const [activityOpen, setActivityOpen] = useState(false);
  const [activityLoading, setActivityLoading] = useState(false);
  const [activityLoadingMore, setActivityLoadingMore] = useState(false);
  const [activityRefreshing, setActivityRefreshing] = useState(false);
  const [activityLoaded, setActivityLoaded] = useState(false);
  const [activity, setActivity] = useState([]);
  const [activityOffset, setActivityOffset] = useState(0);
  const [activityHasMore, setActivityHasMore] = useState(false);
  const [activityError, setActivityError] = useState('');
  const [activityMoreError, setActivityMoreError] = useState('');
  const [activityRefreshError, setActivityRefreshError] = useState('');
  const [activityAnnouncement, setActivityAnnouncement] = useState('');
  const [timelineAction,setTimelineAction]=useState({opening:false,error:''});
  const timelineContextRef=useRef(null);
  if(!timelineContextRef.current||timelineContextRef.current.id!==offer.id){if(timelineContextRef.current)timelineContextRef.current.active=false;timelineContextRef.current={id:offer.id,active:true};}
  const timelineContext=timelineContextRef.current,timelineCurrent=()=>timelineContext.active&&timelineContextRef.current===timelineContext;
  useEffect(()=>{timelineContext.active=true;return()=>{timelineContext.active=false;};},[timelineContext]);
  const offerAddress = displayOfferAddress(offer);
  const offerContext = describeOfferForAccessibility(offer, offerAddress);
  const status = displayOfferStatus(offer);
  const primaryActionLabel = primaryOfferActionLabel(offer);
  const badge = statusColor(status);
  const canRefresh = offerStatusTone(status) === 'pending';
  const canOpenCompletedPdf = status === 'Buyer Signatures Complete';
  const refreshStatus = () => runSingleFlightAction(statusRefreshLock, async () => {
    setRefreshing(true);
    setRefreshMessage('');
    try {
      const latestStatus = await onRefreshStatus(offer);
      setRefreshMessage(describeSigningRefreshResult(latestStatus));
    } catch (error) {
      setRefreshMessage(error.message || 'We couldn’t refresh the signing status. Please try again.');
    } finally {
      setRefreshing(false);
    }
  });
  const openSavedOffer = () => runSingleFlightAction(offerOpenLock, async () => {
    setOpeningOffer(true);
    try {
      await onOpenOffer(offer);
    } finally {
      setOpeningOffer(false);
    }
  });
  const openContractTimeline=()=>runSingleFlightAction(offerOpenLock,async()=>{
    if(!timelineCurrent()||typeof onOpenContractTimeline!=='function')return false;
    setTimelineAction({opening:true,error:''});
    try{if(await onOpenContractTimeline(offer.id,{canEnter:timelineCurrent})!==true)throw Error('Timeline unavailable');return true;}
    catch{if(timelineCurrent())setTimelineAction({opening:false,error:'The contract timeline could not be opened. Try again.'});return false;}
    finally{if(timelineCurrent())setTimelineAction(previous=>({...previous,opening:false}));}
  });
  const reuseSavedTerms = () => runSingleFlightAction(termsReuseLock, async () => {
    setReusingTerms(true);
    try {
      await onReuseTerms(offer);
    } finally {
      setReusingTerms(false);
    }
  });
  const confirmDuplicateOffer = () => runSingleFlightAction(duplicateOfferLock, async () => {
    setConfirmingDuplicate(true);
    try {
      await onDuplicateOffer(offer);
    } finally {
      setConfirmingDuplicate(false);
    }
  });
  const openCompletedPdf = () => runSingleFlightAction(completedPdfLock, async () => {
    setDownloadingPdf(true);
    setPdfMessage('');
    try {
      await onDownloadCompletedPdf(offer);
      setPdfMessage('The completed offer PDF opened.');
    } catch (error) {
      setPdfMessage(error.message || 'We couldn’t open the completed offer PDF. Please try again.');
    } finally {
      setDownloadingPdf(false);
    }
  });
  const loadActivity = () => runSingleFlightAction(activityLoadLock, async () => {
    setActivityLoading(true);
    setActivityError('');
    setActivityAnnouncement('');
    try {
      const page = await onLoadActivity(offer, 0);
      setActivity(page.events);
      setActivityOffset(page.nextOffset);
      setActivityHasMore(page.hasMore);
      setActivityMoreError('');
      setActivityRefreshError('');
      setActivityLoaded(true);
      setActivityAnnouncement('Recent activity loaded.');
    } catch (error) {
      setActivityError(error.message || 'We couldn’t load this offer’s activity. Try again.');
    } finally {
      setActivityLoading(false);
    }
  });
  const refreshActivity = () => runSingleFlightAction(activityLoadLock, async () => {
    setActivityRefreshing(true);
    setActivityRefreshError('');
    setActivityAnnouncement('');
    try {
      const page = await onLoadActivity(offer, 0);
      setActivity(current => mergeOfferActivityEvents(current, page.events));
      setActivityOffset(page.nextOffset);
      setActivityHasMore(page.hasMore);
      setActivityMoreError('');
      setActivityAnnouncement('Recent activity refreshed.');
    } catch (error) {
      setActivityRefreshError(error.message || 'We couldn’t refresh this offer’s activity. Showing the activity already loaded.');
    } finally {
      setActivityRefreshing(false);
    }
  });
  const loadMoreActivity = () => runSingleFlightAction(activityLoadLock, async () => {
    if (!activityHasMore || activityLoadingMore) return;
    setActivityLoadingMore(true);
    setActivityMoreError('');
    setActivityAnnouncement('');
    try {
      const page = await onLoadActivity(offer, activityOffset);
      setActivity(current => mergeOfferActivityEvents(current, page.events));
      setActivityOffset(page.nextOffset);
      setActivityHasMore(page.hasMore);
      setActivityAnnouncement('Older activity loaded.');
    } catch (error) {
      setActivityMoreError(error.message || 'We couldn’t load older activity. Try again.');
    } finally {
      setActivityLoadingMore(false);
    }
  });
  const toggleActivity = () => {
    const opening = !activityOpen;
    setActivityOpen(opening);
    if (opening && !activityLoaded && !activityLoading) void loadActivity();
  };
  return (
    <View style={styles.offerCard}>
      <View style={styles.offerTopLine}>
        <Text style={styles.offerAddress} numberOfLines={2}>{offerAddress}</Text>
        <View style={[styles.statusPill, statusColor(status)]}>
          <Text style={[styles.statusText, { color: badge.color }]}>{status}</Text>
        </View>
      </View>
      <Text style={styles.offerBuyer}>{offer.buyer_name || 'Buyer not added'}</Text>
      {!!offer.buyer2_name && <Text style={styles.offerCoBuyer}>Co-buyer: {offer.buyer2_name}</Text>}
      {hasActiveDeliveryBounce(offer) && <Text accessibilityLiveRegion="polite" style={styles.deliveryWarning}>A signature invitation email bounced. Review the recipient details in SignWell before following up.</Text>}
      <View style={styles.offerBottomLine}>
        <Text style={styles.offerPrice}>{displayOfferPrice(offer.offer_price)}</Text>
        <Text style={styles.offerDate}>{displayOfferDate(offer.last_updated || offer.created_at)}</Text>
      </View>
      <View style={styles.offerActionRow}>
        {primaryActionLabel === 'Continue draft' && <Pressable accessibilityRole="button" accessibilityLabel={`Edit draft for ${offerContext} in the app`} accessibilityHint={savedOfferMutationsAllowed ? 'Edit the buyer and price saved in this draft. Update the property address in HomeOfferFlow.' : 'Refresh your account before editing saved offer details.'} accessibilityState={{ disabled: !savedOfferMutationsAllowed }} disabled={!savedOfferMutationsAllowed} onPress={() => onEditDraft(offer)} style={[styles.offerOpenAction, !savedOfferMutationsAllowed && styles.disabled]}>
          <Text style={styles.smallActionText}>Edit draft in app</Text>
        </Pressable>}
        <Pressable accessibilityRole="button" accessibilityLabel={`Review saved offer for ${offerContext} in the app`} accessibilityHint="Shows saved transaction details inside this app." accessibilityState={{ disabled: openingOffer||timelineAction.opening, busy: openingOffer }} disabled={openingOffer||timelineAction.opening} onPress={openSavedOffer} style={[styles.offerOpenAction, (openingOffer||timelineAction.opening) && styles.disabled]}>
          <Text accessibilityLiveRegion="polite" style={styles.smallActionText}>{openingOffer ? 'Opening…' : 'Review offer in app'}</Text>
        </Pressable>
        {typeof onOpenContractTimeline==='function'&&<Pressable accessibilityRole="button" accessibilityLabel={`${timelineAction.opening?'Opening contract timeline':'Open contract timeline'} for ${offerContext} in the app`} accessibilityHint="View saved contract dates and calendar options. The app checks the current offer before editing." accessibilityState={{disabled:openingOffer||timelineAction.opening,busy:timelineAction.opening}} disabled={openingOffer||timelineAction.opening} onPress={openContractTimeline} style={[styles.offerOpenAction,(openingOffer||timelineAction.opening)&&styles.disabled]}><Text accessibilityLiveRegion="polite" style={styles.smallActionText}>{timelineAction.opening?'Opening…':'Contract timeline'}</Text></Pressable>}
        <Pressable accessibilityRole="button" accessibilityLabel={`Start an offer using terms from ${offerContext}`} accessibilityHint={savedOfferMutationsAllowed ? 'Starts a new offer in HomeOfferFlow using reusable terms. Enter the new buyer and property; uploaded documents are not copied.' : 'Refresh your account before reusing saved offer terms.'} accessibilityState={{ disabled: !savedOfferMutationsAllowed || reusingTerms, busy: reusingTerms }} disabled={!savedOfferMutationsAllowed || reusingTerms} onPress={reuseSavedTerms} style={[styles.offerOpenAction, (!savedOfferMutationsAllowed || reusingTerms) && styles.disabled]}>
          <Text accessibilityLiveRegion="polite" style={styles.smallActionText}>{reusingTerms ? 'Opening…' : 'Start with these terms'}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={`${confirmingDuplicate ? 'Copying offer for' : 'Create a copy of the'} ${offerContext} offer`} accessibilityHint={savedOfferMutationsAllowed ? 'Creates a new draft with the current buyer, property, and price. Uploaded documents and signing status are not copied.' : 'Refresh your account before copying saved offer details.'} accessibilityState={{ disabled: !savedOfferMutationsAllowed || confirmingDuplicate, busy: confirmingDuplicate }} disabled={!savedOfferMutationsAllowed || confirmingDuplicate} onPress={confirmDuplicateOffer} style={[styles.offerOpenAction, (!savedOfferMutationsAllowed || confirmingDuplicate) && styles.disabled]}>
          <Text accessibilityLiveRegion="polite" style={styles.smallActionText}>{confirmingDuplicate ? 'Copying…' : 'Duplicate offer'}</Text>
        </Pressable>
      </View>
      {!!timelineAction.error&&<Text accessibilityRole="alert" style={styles.deliveryWarning}>{timelineAction.error}</Text>}
      {(canRefresh || !!refreshMessage) && (
        <View style={styles.statusRefreshRow}>
          {canRefresh && <Pressable accessibilityRole="button" accessibilityLabel={`${refreshing ? 'Checking signing status for' : 'Refresh signing status for'} ${offerContext}`} accessibilityState={{ disabled: refreshing, busy: refreshing }} disabled={refreshing} onPress={refreshStatus} style={styles.smallAction}>
            <Text style={styles.smallActionText}>{refreshing ? 'Checking…' : 'Refresh signing status'}</Text>
          </Pressable>}
          <Text accessibilityLiveRegion="polite" style={styles.refreshMessage}>{refreshMessage}</Text>
        </View>
      )}
      {canOpenCompletedPdf && (
        <View style={styles.statusRefreshRow}>
          <Pressable accessibilityRole="button" accessibilityLabel={`${downloadingPdf ? 'Opening completed PDF for' : 'Open completed PDF for'} ${offerContext}`} accessibilityHint="Checks that every required signer has finished, then opens the signed offer PDF." accessibilityState={{ disabled: downloadingPdf, busy: downloadingPdf }} disabled={downloadingPdf} onPress={openCompletedPdf} style={styles.smallAction}>
            <Text style={styles.smallActionText}>{downloadingPdf ? 'Opening signed PDF…' : 'View signed offer PDF'}</Text>
          </Pressable>
          {!!pdfMessage && <Text accessibilityLiveRegion="polite" style={styles.refreshMessage}>{pdfMessage}</Text>}
        </View>
      )}
      <Pressable accessibilityRole="button" accessibilityLabel={`${activityOpen ? 'Hide' : 'Show'} recent activity for ${offerContext}`} accessibilityState={{ expanded: activityOpen }} onPress={toggleActivity} style={styles.activityToggle}>
        <Text style={styles.smallActionText}>{activityOpen ? 'Hide recent activity' : 'Show recent activity'}</Text>
      </Pressable>
      {activityOpen && (
        <View style={styles.activityPanel}>
          {!!activityAnnouncement && <Text accessibilityLiveRegion="polite" style={styles.activityMeta}>{activityAnnouncement}</Text>}
          {activityLoading ? (
            <View accessibilityLiveRegion="polite" style={styles.activityLoading}>
              <ActivityIndicator color={colors.accent} />
              <Text style={styles.activityMeta}>Loading recent activity for {offerContext}…</Text>
            </View>
          ) : activityError ? (
            <View>
              <Text accessibilityLiveRegion="polite" style={styles.activityMeta}>{activityError}</Text>
              <Pressable accessibilityRole="button" accessibilityLabel={`Retry recent activity for ${offerContext}`} accessibilityHint="Loads the latest activity for this offer." onPress={loadActivity} style={styles.smallAction}><Text style={styles.smallActionText}>Try again</Text></Pressable>
            </View>
          ) : activity.length ? activity.map((event) => (
            <View key={event.id} style={styles.activityItem}>
              <Text style={styles.activityLabel}>{event.label}</Text>
              <Text style={styles.activityMeta}>{event.date}{event.status ? ` · ${event.status}` : ''}</Text>
            </View>
          )) : <Text style={styles.activityMeta}>No recent activity yet.</Text>}
          {activityLoaded && !activityLoading && !activityError && (
            <View>
              {!!activityRefreshError && <Text accessibilityLiveRegion="polite" style={styles.activityMeta}>{activityRefreshError}</Text>}
              <Pressable accessibilityRole="button" accessibilityLabel={`${activityRefreshing ? 'Refreshing' : 'Refresh'} recent activity for ${offerContext}`} accessibilityState={{ busy: activityRefreshing, disabled: activityRefreshing || activityLoadingMore }} disabled={activityRefreshing || activityLoadingMore} onPress={refreshActivity} style={styles.activityPageAction}>
                <Text style={styles.smallActionText}>{activityRefreshing ? 'Refreshing…' : 'Refresh activity'}</Text>
              </Pressable>
            </View>
          )}
          {activityHasMore && !activityLoading && !activityError && (activityLoadingMore ? (
            <View accessibilityLiveRegion="polite" style={styles.activityLoading}>
              <ActivityIndicator color={colors.accent} />
              <Text style={styles.activityMeta}>Loading older activity for {offerContext}…</Text>
            </View>
          ) : (
            <View>
              {!!activityMoreError && <Text accessibilityLiveRegion="polite" style={styles.activityMeta}>{activityMoreError}</Text>}
              <Pressable accessibilityRole="button" accessibilityLabel={activityRefreshing ? `Wait for activity refresh to finish for ${offerContext}` : `${activityMoreError ? 'Retry loading' : 'Load'} older activity for ${offerContext}`} accessibilityHint="Loads the next page of this offer’s activity." accessibilityState={{ disabled: activityLoadingMore || activityRefreshing, busy: activityLoadingMore }} disabled={activityLoadingMore || activityRefreshing} onPress={loadMoreActivity} style={[styles.activityPageAction, (activityLoadingMore || activityRefreshing) && styles.disabled]}>
                <Text style={styles.smallActionText}>{activityRefreshing ? 'Wait for refresh…' : activityMoreError ? 'Try again' : 'Load older activity'}</Text>
              </Pressable>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

function OfferReviewScreen({ review, onBack, onRetry, onContinue, onCopiedOfferVisible, onOpenCompletedPdf, onOpenUnsignedPdf, onRefreshStatus, onOpenContractTimeline }) {
  const offerId=review.offer?.id||null,contextRef=useRef(null);
  if(!contextRef.current||contextRef.current.id!==offerId){if(contextRef.current)contextRef.current.active=false;contextRef.current={id:offerId,active:true,busy:false};}
  const context=contextRef.current,current=()=>context.active&&contextRef.current===context;
  const [action,setAction]=useState({id:offerId,kind:null,message:'',error:false});
  const visible=action.id===offerId?action:{kind:null,message:'',error:false},busy=!!visible.kind;
  useEffect(()=>{context.active=true;const back=BackHandler.addEventListener('hardwareBackPress',()=>{if(!context.busy)onBack();return true;});return()=>{context.active=false;back.remove();};},[context,onBack]);
  const run=async(kind,work,message)=>{
    if(!current()||context.busy)return false;context.busy=true;setAction({id:offerId,kind,message:'',error:false});
    try{const result=await work();if(current())setAction({id:offerId,kind:null,message:typeof message==='function'?message(result):message||'',error:false});return current();}
    catch{if(current())setAction({id:offerId,kind:null,message:kind==='status'?'Signing status could not be confirmed. Refresh it before relying on the displayed status.':kind==='continue'?'The saved offer could not be opened. Try again.':kind==='timeline'?'The contract timeline could not be opened. Try again.':kind==='details'?'The saved offer details could not be refreshed. Try again.':kind.endsWith('-print')?'Printing was cancelled or unavailable. You can reopen print options.':kind.endsWith('-share')?'Sharing options could not be opened. Try again.':'The PDF could not be opened. Refresh the saved offer and try again.',error:true});return false;}
    finally{context.busy=false;}
  };
  const back=()=>{if(!context.busy)onBack();};
  const openPdf=(kind,output='preview')=>run(output==='preview'?kind:`${kind}-${output}`,()=>{
    const callback=kind==='signed'?onOpenCompletedPdf:onOpenUnsignedPdf;
    return output==='preview'?callback(review.offer):callback(review.offer,{action:output});
  },output==='print'?'Check your device or printer to confirm printing. Signing status is unchanged.':output==='share'?'Sharing options opened. Confirm any save or delivery in the app you choose.':'');
  const outputButtons=kind=>['print','share'].map(output=>{
    const copy=kind==='signed'?'completed':'unsigned',label=`${output==='print'?'Print':'Share'} ${copy} offer PDF`,working=visible.kind===`${kind}-${output}`;
    return <Pressable key={output} accessibilityRole="button" accessibilityLabel={label} accessibilityHint={output==='print'?'Opens the device print dialog for the existing PDF. Confirm your printer, pages and copies.':'Opens the device share dialog for the existing PDF. Choose where to save or send it.'} accessibilityState={{disabled:busy,busy:working}} disabled={busy} onPress={()=>openPdf(kind,output)} style={styles.outlineButton}><Text style={styles.outlineButtonText}>{working?'Opening options…':label}</Text></Pressable>;
  });
  const refreshStatus=()=>run('status',async()=>{const result=await onRefreshStatus(review.offer);if(current())await onRetry();return result;},describeSigningRefreshResult);
  const continueOffer=()=>run('continue',()=>onContinue(review.offer));
  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <Text accessibilityRole="header" style={styles.headerTitle}>Saved offer details</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Back to your offers" disabled={busy} accessibilityState={{disabled:busy}} onPress={back} style={styles.headerSignOut}><Text style={styles.headerSignOutText}>Back</Text></Pressable>
      </View>
      <ScrollView contentContainerStyle={styles.offerList}>
        {review.status === 'loading' ? <View accessibilityLiveRegion="polite" style={styles.centerState}><ActivityIndicator color={colors.accent} /><Text style={styles.stateText}>Loading saved offer details…</Text></View> : review.status === 'error' ? <View accessibilityRole="alert" style={styles.profileCard}>
          <Text style={styles.stateTitle}>This offer didn’t load</Text><Text style={styles.stateText}>{review.error}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Retry loading saved offer details" disabled={busy} onPress={()=>run('details',onRetry)} style={styles.outlineButton}><Text style={styles.outlineButtonText}>Try again</Text></Pressable>
        </View> : <>
          {review.offer.justCopied && <Text accessibilityLiveRegion="polite" style={styles.message}>Copy created.</Text>}
          <Text accessibilityRole="header" style={styles.profileName} onLayout={()=>{
            if(current()&&review.status==='ready'&&review.detail.id===offerId&&review.offer.justCopied)void Promise.resolve(onCopiedOfferVisible?.(review.offer)).catch(()=>{});
          }}>{review.detail.address}</Text>
          <Text style={styles.profileCaption}>{review.detail.status}</Text>
          <Text style={styles.iabsFootnote}>Saved transaction summary. Review the complete documents before signing or sending.</Text>
          {review.detail.sections.map(section => <View key={section.title} style={[styles.profileCard, { marginTop: 16 }]}>
            <Text accessibilityRole="header" style={styles.iabsTitle}>{section.title}</Text>
            {section.fields.map(field => <View key={field.label} style={{ marginTop: 12 }}><Text style={styles.profileLabel}>{field.label}</Text><Text selectable style={styles.profileValue}>{field.value}</Text></View>)}
          </View>)}
          <Pressable accessibilityRole="button" accessibilityLabel="Refresh saved offer details" disabled={busy} onPress={()=>run('details',onRetry)} style={styles.outlineButton}><Text style={styles.outlineButtonText}>Refresh details</Text></Pressable>
          {review.detail.signingStatusAvailable && typeof onRefreshStatus==='function' && <Pressable accessibilityRole="button" accessibilityLabel={visible.kind==='status'?'Refreshing signing status':'Refresh signing status'} accessibilityState={{disabled:busy,busy:visible.kind==='status'}} disabled={busy} onPress={refreshStatus} style={styles.outlineButton}><Text style={styles.outlineButtonText}>{visible.kind==='status'?'Checking signing status…':'Refresh signing status'}</Text></Pressable>}
          {typeof onOpenContractTimeline==='function'&&<Pressable accessibilityRole="button" accessibilityLabel="Open contract timeline" disabled={busy} onPress={()=>run('timeline',async()=>{if(await onOpenContractTimeline(review.offer.id)!==true)throw Error('Timeline unavailable');})} style={styles.outlineButton}><Text style={styles.outlineButtonText}>Contract timeline</Text></Pressable>}
          {review.detail.completedPdfAvailable && <Pressable accessibilityRole="button" accessibilityLabel={visible.kind==='signed'?'Opening completed offer PDF':'Open completed offer PDF'} accessibilityState={{disabled:busy,busy:visible.kind==='signed'}} disabled={busy} onPress={()=>openPdf('signed')} style={[styles.primaryButton,busy&&styles.disabled]}><Text style={styles.primaryButtonText}>{visible.kind==='signed'?'Opening PDF…':'Open completed PDF'}</Text></Pressable>}
          {review.detail.unsignedPdfAvailable && typeof onOpenUnsignedPdf==='function' && <View><Pressable accessibilityRole="button" accessibilityLabel={visible.kind==='unsigned'?'Opening unsigned offer PDF':'Open unsigned offer PDF'} accessibilityHint="Opens the prepared offer copy inside the app for review, sharing or printing. Signatures are not included." accessibilityState={{disabled:busy,busy:visible.kind==='unsigned'}} disabled={busy} onPress={()=>openPdf('unsigned')} style={styles.outlineButton}><Text style={styles.outlineButtonText}>{visible.kind==='unsigned'?'Opening PDF…':'Open unsigned PDF'}</Text></Pressable><Text style={styles.iabsFootnote}>Unsigned copy. Signatures are not included. Use the PDF viewer’s sharing or printing options where available.</Text></View>}
          {review.detail.completedPdfAvailable && typeof onOpenCompletedPdf==='function' && outputButtons('signed')}
          {review.detail.unsignedPdfAvailable && typeof onOpenUnsignedPdf==='function' && outputButtons('unsigned')}
          {!!visible.message && <Text accessibilityLiveRegion="polite" style={visible.error?styles.errorMessage:styles.message}>{visible.message}</Text>}
          {typeof onContinue==='function' && <Pressable accessibilityRole="button" accessibilityLabel="Continue this offer in HomeOfferFlow" accessibilityHint="Opens the full offer interview or its saved packet inside the app." accessibilityState={{disabled:busy,busy:visible.kind==='continue'}} disabled={busy} onPress={continueOffer} style={styles.outlineButton}><Text style={styles.outlineButtonText}>{visible.kind==='continue'?'Opening offer…':'Continue offer'}</Text></Pressable>}
          {(review.detail.unsignedPdfAvailable||review.detail.completedPdfAvailable) && <CompletionPartnerPanel key={offerId} contextKey={offerId} disabled={busy} />}
        </>}
      </ScrollView>
    </SafeAreaView>
  );
}

function PreparedDocumentsScreen({ onLoadPage, onOpenPdf, onReviewAgreement, onBack, amendmentAvailable=false }) {
  const [documents, setDocuments] = useState([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [page, setPage] = useState({ hasMore: false, nextOffset: null });
  const [openingId, setOpeningId] = useState(null);
  const [pdfError, setPdfError] = useState('');
  const [pdfMessage, setPdfMessage] = useState('');
  const [historySearch,setHistorySearch]=useState(null);
  const historySearchRef=useRef({epoch:0,busy:false});
  const requestRef = useRef(0);
  const pdfLockRef = useRef(false);
  const pageBusyRef = useRef(false);
  const aliveRef = useRef(true);
  const loadPage = useCallback(async (offset = 0, replace = true) => {
    if (pageBusyRef.current) return;
    pageBusyRef.current = true;
    const request = ++requestRef.current;
    setLoading(true); setError('');
    try {
      const next = await onLoadPage(offset);
      if (!aliveRef.current || request !== requestRef.current) return;
      setDocuments(current => replace ? next.documents : [...new Map([...current, ...next.documents].map(document => [document.id, document])).values()]);
      setPage({ hasMore: next.hasMore, nextOffset: next.nextOffset });
    } catch (failure) {
      if (aliveRef.current && request === requestRef.current) setError(failure.message || 'Your documents could not be loaded. Try again.');
    } finally {
      if (aliveRef.current && request === requestRef.current) { pageBusyRef.current = false; setLoading(false); }
    }
  }, [onLoadPage]);
  useEffect(() => {
    aliveRef.current = true;
    void loadPage();
    return () => { aliveRef.current = false; requestRef.current += 1; pageBusyRef.current = false; historySearchRef.current.epoch++; };
  }, [loadPage]);
  const leave = () => { aliveRef.current = false; requestRef.current += 1; historySearchRef.current.epoch++; onBack(); };
  const changeQuery=value=>{historySearchRef.current={epoch:historySearchRef.current.epoch+1,busy:false};setHistorySearch(null);setQuery(value);};
  const searchAll=async(offset=0,replace=true)=>{
    if(!aliveRef.current||loading||historySearchRef.current.busy||pdfLockRef.current||!query.trim())return;
    const search=query.trim(),epoch=++historySearchRef.current.epoch;historySearchRef.current.busy=true;
    setHistorySearch(previous=>({query:search,documents:!replace&&previous?.query===search?previous.documents:[],page:!replace&&previous?.query===search?previous.page:null,loading:true,error:''}));
    try{
      const next=await onLoadPage(offset,{search});
      if(!aliveRef.current||epoch!==historySearchRef.current.epoch)return;
      setHistorySearch(previous=>({query:search,documents:replace?next.documents:[...new Map([...(previous?.query===search?previous.documents:[]),...next.documents].map(document=>[document.id,document])).values()],page:{hasMore:next.hasMore,nextOffset:next.nextOffset},loading:false,error:''}));
    }catch(failure){if(aliveRef.current&&epoch===historySearchRef.current.epoch)setHistorySearch(previous=>({...previous,loading:false,error:failure.message||'Your search could not be completed. Try again.'}));}
    finally{if(epoch===historySearchRef.current.epoch)historySearchRef.current.busy=false;}
  };
  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => { leave(); return true; });
    return () => back.remove();
  }, [onBack]);
  const openPdf = async (document, action = 'preview') => {
    if (!aliveRef.current || pdfLockRef.current) return;
    pdfLockRef.current = true; setOpeningId(document.id); setPdfError(''); setPdfMessage('');
    try {
      const result = await onOpenPdf(document, {action, isScreenCurrent: () => aliveRef.current});
      if (aliveRef.current && result?.dialogOpened === true && result.action === action) setPdfMessage(action === 'print'
        ? 'Print dialog opened. Confirm printing in your device’s controls.'
        : 'Share options opened. Choose where to save or share the PDF.');
    }
    catch (failure) { if (aliveRef.current) setPdfError(failure.message || 'This document could not be opened. Try again.'); }
    finally { pdfLockRef.current = false; if (aliveRef.current) setOpeningId(null); }
  };
  const reviewAgreement = async document => {
    if (!aliveRef.current || pdfLockRef.current || typeof onReviewAgreement !== 'function') return;
    pdfLockRef.current = true; setOpeningId(document.id); setPdfError(''); setPdfMessage('');
    try { if (await onReviewAgreement(document) !== true) throw Error('This agreement could not be opened. Refresh and try again.'); }
    catch (failure) { if (aliveRef.current) setPdfError(failure.message || 'This agreement could not be opened. Try again.'); }
    finally { pdfLockRef.current = false; if (aliveRef.current) setOpeningId(null); }
  };
  const remote=historySearch?.query===query.trim()?historySearch:null;
  const matches = remote?remote.documents:filterPreparedDocuments(documents, query);
  const visiblePage=remote?.page||(!remote?page:null);
  return <SafeAreaView style={styles.safeArea}>
    <View style={styles.header}><Text accessibilityRole="header" style={styles.headerTitle}>Saved forms</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Back to your workspace" onPress={leave} style={styles.headerSignOut}><Text style={styles.headerSignOutText}>Back</Text></Pressable></View>
    <FlatList data={matches} keyExtractor={document => document.id} contentContainerStyle={styles.offerList} keyboardShouldPersistTaps="handled"
      ListHeaderComponent={<View>
        <Text style={styles.iabsFootnote}>Saved forms and agreements. Offer PDFs are available from your offers.</Text>
        <TextInput accessibilityLabel="Filter loaded documents or search all saved forms" placeholder="Client, form or status" placeholderTextColor={colors.muted} value={query} maxLength={200} onChangeText={changeQuery} autoCorrect={false} autoCapitalize="none" style={[styles.profileInput, { marginTop: 14 }]} />
        <Text accessibilityLiveRegion="polite" style={styles.activityMeta}>{remote?(remote.loading?'Searching saved forms…':remote.error?'Search did not finish.':`Found ${matches.length} saved form${matches.length===1?'':'s'}${remote.page?.hasMore?' — more results available.':'.'}`):loading && !documents.length ? 'Loading saved documents…' : error && !documents.length ? 'Saved documents unavailable' : `Showing ${matches.length} of ${documents.length} loaded documents.`}</Text>
        {!!query.trim()&&<View><Text style={styles.iabsFootnote}>Search client names or form numbers across all saved forms.</Text><Pressable accessibilityRole="button" accessibilityLabel={remote?.loading?'Searching all saved forms':'Search all saved forms'} disabled={loading||Boolean(remote?.loading)} accessibilityState={{disabled:loading||Boolean(remote?.loading),busy:Boolean(remote?.loading)}} onPress={()=>searchAll()} style={[styles.outlineButton,(loading||remote?.loading)&&styles.disabled]}><Text style={styles.outlineButtonText}>{remote?.loading?'Searching…':'Search all saved forms'}</Text></Pressable></View>}
        <Pressable accessibilityRole="button" accessibilityLabel={loading ? 'Refreshing documents' : 'Refresh saved documents'} disabled={loading||Boolean(remote?.loading)} accessibilityState={{ disabled: loading||Boolean(remote?.loading), busy: loading }} onPress={() => remote?searchAll():loadPage()} style={styles.smallAction}><Text style={styles.smallActionText}>{loading ? 'Loading…' : 'Refresh'}</Text></Pressable>
        {!!remote?.error&&<Text accessibilityRole="alert" style={styles.deliveryWarning}>{remote.error}</Text>}
        {!!error && <Text accessibilityRole="alert" style={styles.deliveryWarning}>{error}</Text>}
        {!!pdfError && <Text accessibilityRole="alert" style={styles.deliveryWarning}>{pdfError}</Text>}
        {!!pdfMessage && <Text accessibilityLiveRegion="polite" style={styles.activityMeta}>{pdfMessage}</Text>}
      </View>}
      renderItem={({ item }) => <View style={styles.offerCard}>
        <Text accessibilityRole="header" style={styles.offerAddress}>{item.formCode}</Text>
        <Text style={styles.offerBuyer}>{item.clientNames.join(', ') || 'Client not added'}</Text>
        <Text style={styles.activityMeta}>{item.status}</Text>
        {typeof onReviewAgreement === 'function' && ['TXR-1507','TXR-1501','TXR-1101','TXR-1102',...STANDALONE_FORM_CODES,...(amendmentAvailable?['TREC-39-11']:[])].includes(item.formCode) && <Pressable accessibilityRole="button" accessibilityLabel={`${item.formCode==='TREC-39-11'?'Review amendment':STANDALONE_FORM_CODES.includes(item.formCode)?'Review document':'Review agreement'} for ${item.formCode}, ${item.clientNames.join(', ') || 'client not added'}`} disabled={Boolean(openingId)} accessibilityState={{disabled:Boolean(openingId),busy:openingId===item.id}} onPress={()=>reviewAgreement(item)} style={[styles.outlineButton,openingId && styles.disabled]}><Text style={styles.outlineButtonText}>{item.formCode==='TREC-39-11'?'Review amendment':STANDALONE_FORM_CODES.includes(item.formCode)?'Review document':'Review agreement'}</Text></Pressable>}
        {item.pdfKind ? <View><Pressable accessibilityRole="button" accessibilityLabel={`${item.pdfKind === 'completed' ? 'Open signed PDF' : 'Preview draft PDF'} for ${item.formCode}, ${item.clientNames.join(', ') || 'client not added'}`} disabled={Boolean(openingId)} accessibilityState={{ disabled: Boolean(openingId), busy: openingId === item.id }} onPress={() => openPdf(item)} style={[styles.outlineButton, openingId && styles.disabled]}><Text style={styles.outlineButtonText}>{openingId === item.id ? 'Opening PDF…' : item.pdfKind === 'completed' ? 'Open signed PDF' : 'Preview draft PDF'}</Text></Pressable>
          {['print', 'share'].map(action => <Pressable key={action} accessibilityRole="button" accessibilityLabel={`${action === 'print' ? 'Print' : 'Share'} ${item.pdfKind === 'completed' ? 'signed' : 'draft'} PDF for ${item.formCode}, ${item.clientNames.join(', ') || 'client not added'}`} disabled={Boolean(openingId)} accessibilityState={{disabled:Boolean(openingId),busy:openingId===item.id}} onPress={()=>openPdf(item,action)} style={[styles.outlineButton,openingId && styles.disabled]}><Text style={styles.outlineButtonText}>{action === 'print' ? 'Print' : 'Share'} {item.pdfKind === 'completed' ? 'signed' : 'draft'} PDF</Text></Pressable>)}
        </View> : <Text style={styles.iabsFootnote}>A signed PDF will be available when signing is complete.</Text>}
      </View>}
      ListEmptyComponent={<View style={styles.emptyCard}><Text style={styles.emptyTitle}>{remote?(remote.loading?'Searching saved forms…':remote.error?'Search did not finish':'No matching saved forms'):loading ? 'Loading your documents…' : error && !documents.length ? 'Documents didn’t load' : documents.length ? 'No matching loaded documents' : 'No saved forms yet'}</Text><Text style={styles.emptyText}>{remote?'Try another client name or form number.':documents.length ? 'Try another client, form or status, or load more documents below.' : 'Forms saved in HomeOfferFlow will appear here.'}</Text></View>}
      ListFooterComponent={<View>
        {loading && <ActivityIndicator accessibilityLabel="Loading saved documents" color={colors.accent} />}
        {visiblePage?.hasMore && <Pressable accessibilityRole="button" accessibilityLabel={remote?'Load more saved form search results':'Load older saved documents'} disabled={loading||Boolean(remote?.loading)} accessibilityState={{ disabled: loading||Boolean(remote?.loading), busy: loading||Boolean(remote?.loading) }} onPress={() => remote?searchAll(visiblePage.nextOffset,false):loadPage(visiblePage.nextOffset, false)} style={styles.outlineButton}><Text style={styles.outlineButtonText}>{remote?'Load more search results':'Load older documents'}</Text></Pressable>}
        {!!error && !remote && !page.hasMore && <Pressable accessibilityRole="button" accessibilityLabel="Retry loading saved documents" disabled={loading} onPress={() => loadPage()} style={styles.outlineButton}><Text style={styles.outlineButtonText}>Try again</Text></Pressable>}
      </View>} />
  </SafeAreaView>;
}

function NativeIabsCard({ onLoad, onChoose, onUpload, onRemove, onOpenPdf, onChanged }) {
  const [document, setDocument] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);
  const alive = useRef(true), lock = useRef(false), generation = useRef(0);
  const refresh = async () => {
    if (lock.current) return;
    lock.current = true; const request = ++generation.current;
    setLoading(true); setFailed(false); setMessage('');
    try { const result = await onLoad(); if (alive.current && request === generation.current) setDocument(result); }
    catch (error) { if (alive.current && request === generation.current) { setFailed(true); setMessage(error.message); } }
    finally { if (alive.current && request === generation.current) { setLoading(false); lock.current = false; } }
  };
  useEffect(() => { alive.current = true; refresh(); return () => { alive.current = false; generation.current++; lock.current = false; }; }, [onLoad]);
  const update = async () => {
    if (lock.current) return;
    lock.current = true; const request = ++generation.current;
    const current = () => alive.current && generation.current === request;
    setBusy('upload'); setMessage('');
    try {
      const saved = await onLoad(); if (!current()) return;
      setDocument(saved); setFailed(false);
      const selection = await onChoose(); if (!selection || !current()) return;
      if (saved) {
        const accepted = await new Promise(resolve => Alert.alert('Replace saved IABS?', 'Replace your saved IABS with this PDF? Existing packets will not change.', [{text:'Cancel',style:'cancel',onPress:()=>resolve(false)},{text:'Replace',onPress:()=>resolve(true)}], {cancelable:true,onDismiss:()=>resolve(false)}));
        if (!accepted || !current()) return;
      }
      const result = await onUpload(selection, saved); if (!current()) return;
      setDocument(result); setMessage('IABS saved privately. Choose whether to include it separately for each offer.');
      Promise.resolve(onChanged()).catch(() => {});
    } catch (error) { if (current()) { setFailed(true); setMessage(error.message); } }
    finally { lock.current = false; if (current()) setBusy(''); }
  };
  const remove = async () => {
    if (lock.current || !document) return;
    lock.current = true; const request = ++generation.current;
    const current = () => alive.current && generation.current === request;
    setBusy('remove'); setMessage('');
    try {
      const accepted = await new Promise(resolve => Alert.alert('Remove saved IABS?', 'Remove this PDF from your profile? Existing packets will not change.', [{text:'Cancel',style:'cancel',onPress:()=>resolve(false)},{text:'Remove',style:'destructive',onPress:()=>resolve(true)}],{cancelable:true,onDismiss:()=>resolve(false)}));
      if (!accepted || !current()) return;
      await onRemove(document); if (!current()) return;
      setDocument(null); setFailed(false); setMessage('IABS removed from your profile.');
      Promise.resolve(onChanged()).catch(() => {});
    } catch(error) { if (current()) { setFailed(true); setMessage(error.message); } }
    finally {lock.current=false;if(current())setBusy('');}
  };
  const preview = async () => {
    if (lock.current || !document) return;
    lock.current = true; const request = ++generation.current; setBusy('preview'); setMessage('');
    try { await onOpenPdf(document); } catch (error) { if (alive.current && request === generation.current) setMessage(error.message); }
    finally { lock.current = false; if (alive.current && request === generation.current) setBusy(''); }
  };
  const disabled = loading || !!busy;
  return <View style={styles.profileCard}>
    <Text accessibilityRole="header" style={styles.iabsTitle}>My IABS</Text>
    {loading ? <Text style={styles.iabsStatus}>Checking your saved IABS…</Text> : failed ? <Text style={styles.iabsStatus}>Check your saved IABS before making another change.</Text> : document ? <><Text style={styles.iabsStatus}>Saved privately to your profile</Text><Text style={styles.iabsFilename} numberOfLines={2}>{document.original_filename}</Text></> : <Text style={styles.iabsStatus}>No IABS PDF is saved to your profile yet.</Text>}
    {!!message && <Text accessibilityLiveRegion="polite" style={styles.iabsStatus}>{message}</Text>}
    <Text style={styles.iabsFootnote}>Your brokerage-approved PDF, up to 10 MB. Choose whether to include it separately for each offer.</Text>
    <Pressable accessibilityRole="button" accessibilityLabel="Upload or replace IABS PDF" accessibilityHint="Choose a PDF from your phone without leaving HomeOfferFlow." accessibilityState={{disabled,busy:busy==='upload'}} disabled={disabled} onPress={update} style={[styles.iabsWebAction,disabled&&styles.disabled]}><Text style={styles.iabsWebActionText}>{busy==='upload' ? 'Updating IABS…' : document ? 'Replace IABS PDF' : 'Upload IABS PDF'}</Text></Pressable>
    {!!document && !failed && <Pressable accessibilityRole="button" accessibilityLabel="Open saved IABS PDF" disabled={disabled} accessibilityState={{disabled,busy:busy==='preview'}} onPress={preview} style={styles.iabsWebAction}><Text style={styles.iabsWebActionText}>{busy==='preview' ? 'Opening…' : 'Open saved IABS PDF'}</Text></Pressable>}
    {!!document && !failed && <Pressable accessibilityRole="button" accessibilityLabel="Remove saved IABS PDF" disabled={disabled} accessibilityState={{disabled,busy:busy==='remove'}} onPress={remove} style={styles.iabsWebAction}><Text style={styles.iabsWebActionText}>{busy==='remove' ? 'Removing…' : 'Remove saved IABS PDF'}</Text></Pressable>}
    <Pressable accessibilityRole="button" accessibilityLabel="Refresh saved IABS" disabled={disabled} accessibilityState={{disabled}} onPress={refresh} style={styles.iabsWebAction}><Text style={styles.iabsWebActionText}>Check saved IABS</Text></Pressable>
  </View>;
}

function AgentOnboardingButton({ onOpen }) {
  const [opening, setOpening] = useState(false);
  const openingLock = useRef(false);
  const open = () => runSingleFlightAction(openingLock, async () => {
    setOpening(true);
    try {
      await onOpen();
    } finally {
      setOpening(false);
    }
  });

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={opening ? 'Opening account setup' : 'Create an agent account'}
        accessibilityHint="Create an account and verify your email inside HomeOfferFlow."
        accessibilityState={{ disabled: opening, busy: opening }}
        disabled={opening}
        onPress={open}
        style={[styles.agentOnboardingButton, opening && styles.disabled]}
      >
        <Text accessibilityLiveRegion="polite" style={styles.agentOnboardingText}>
          {opening ? 'Opening account setup…' : 'Create an agent account'}
        </Text>
      </Pressable>
      <Text style={styles.onboardingFootnote}>
        Create your account here, verify your email, then add your agent details.
      </Text>
    </>
  );
}

function SignInScreen({ busy, message, onSubmit, onEmailChange, onOpenPrivacyPolicy, onOpenAgentOnboarding, onOpenSampleWorkspace, onOpenSignInSupport, onRequestAccountDeletion }) {
  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState('');
  const [accountDeletionRequestBusy, setAccountDeletionRequestBusy] = useState(false);
  const [accountDeletionRequestMessage, setAccountDeletionRequestMessage] = useState('');
  const accountDeletionEmailInputRef = useRef(null);
  const accountDeletionRequestLockRef = useRef(false);
  const [resendCooldowns, setResendCooldowns] = useState([]);
  const [cooldownNow, setCooldownNow] = useState(() => Date.now());
  const submitInFlight = useRef(false);
  const resendCooldownSeconds = getSignInResendCooldownSeconds(email, resendCooldowns, cooldownNow);

  useEffect(() => {
    if (!resendCooldownSeconds) return undefined;
    const timer = setInterval(() => setCooldownNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [resendCooldownSeconds > 0, resendCooldowns, email]);

  const submit = async () => {
    if (busy || submitInFlight.current || resendCooldownSeconds > 0) return;
    if (!isValidAgentEmail(email)) {
      setEmailError('Enter a valid email address.');
      return;
    }
    setEmailError('');
    Keyboard.dismiss();
    const requestedEmail = email;
    submitInFlight.current = true;
    try {
      const shouldCooldown = await onSubmit(requestedEmail);
      if (shouldCooldown === true && requestedEmail.trim()) {
        const now = Date.now();
        setResendCooldowns(current => addSignInResendCooldown(current, requestedEmail, now));
        setCooldownNow(now);
      }
    } finally {
      submitInFlight.current = false;
    }
  };

  const requestAccountDeletion = async () => {
    if (accountDeletionRequestLockRef.current) return;
    if (!isValidAgentEmail(email)) {
      setAccountDeletionRequestMessage('Enter the email address associated with your HomeOfferFlow account above, then choose Request account deletion again.');
      accountDeletionEmailInputRef.current?.focus();
      return;
    }
    accountDeletionRequestLockRef.current = true;
    setAccountDeletionRequestBusy(true);
    setAccountDeletionRequestMessage('');
    try {
      await onRequestAccountDeletion(email.trim());
    } catch {
      setAccountDeletionRequestMessage('Your email app could not be opened. Email support@homeofferflow.com with the subject “Privacy Request” to request account deletion.');
    } finally {
      accountDeletionRequestLockRef.current = false;
      setAccountDeletionRequestBusy(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="light-content" />
      <KeyboardAvoidingView style={styles.signInWrap} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          style={styles.signInScroll}
          contentContainerStyle={styles.signInContent}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
        >
          <View style={styles.brandMark}><Text style={styles.brandMarkText}>H</Text></View>
          <Text style={styles.eyebrow}>HOME OFFER FLOW</Text>
          <Text accessibilityRole="header" style={styles.signInTitle}>Your agent workspace, ready when you are.</Text>
          <Text style={styles.bodyCopy}>Sign in with the email address on your HomeOfferFlow account.</Text>
          <Text style={styles.fieldLabel}>Email address</Text>
          <TextInput
            ref={accountDeletionEmailInputRef}
            autoCapitalize="none" autoComplete="email" autoCorrect={false} keyboardType="email-address"
            editable={!busy} onChangeText={(value) => { setEmail(value); setEmailError(''); setCooldownNow(Date.now()); onEmailChange(); }}
            placeholder="you@example.com" placeholderTextColor={colors.muted}
            returnKeyType="send" style={[styles.emailInput, busy && styles.disabled]} value={email}
            accessibilityLabel="Email address" accessibilityState={{ disabled: busy }}
            onSubmitEditing={submit}
          />
          <Pressable accessibilityRole="button" accessibilityLabel={busy ? 'Sending sign-in link' : resendCooldownSeconds ? `Resend sign-in link in ${resendCooldownSeconds} ${resendCooldownSeconds === 1 ? 'second' : 'seconds'}` : 'Email me a sign-in link'} accessibilityState={{ disabled: busy || resendCooldownSeconds > 0, busy }} disabled={busy || resendCooldownSeconds > 0} onPress={submit} style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed, (busy || resendCooldownSeconds > 0) && styles.disabled]}>
            {busy ? (
              <View style={styles.signInSubmitContent}>
                <ActivityIndicator color={colors.accentText} />
                <Text style={styles.primaryButtonText}>Sending…</Text>
              </View>
            ) : <Text style={styles.primaryButtonText}>{resendCooldownSeconds ? `Try again in ${resendCooldownSeconds}s` : 'Email me a sign-in link'}</Text>}
          </Pressable>
          <Text accessibilityRole={emailError ? 'alert' : undefined} accessibilityLiveRegion="polite" style={[styles.message, (emailError || message?.error) && styles.errorMessage]}>{emailError || message?.text || ''}</Text>
          <Text style={styles.onboardingPrompt}>New to HomeOfferFlow?</Text>
          <AgentOnboardingButton onOpen={onOpenAgentOnboarding} />
          <Pressable accessibilityRole="button" accessibilityLabel="Explore a sample workspace" accessibilityHint="Shows fictional offer and signing examples. Nothing here is saved, shared, or sent." onPress={onOpenSampleWorkspace} style={styles.sampleWorkspaceLink}>
            <Text style={styles.sampleWorkspaceLinkText}>Explore a sample workspace</Text>
          </Pressable>
          <Text style={styles.signInFootnote}>
            The link expires for your security. Open it on this device to continue.{' '}
            <Text accessibilityRole="link" onPress={onOpenPrivacyPolicy} style={styles.policyLink}>Privacy Policy</Text>
          </Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Open HomeOfferFlow support for sign-in help" accessibilityHint="Shows sign-in help inside HomeOfferFlow. Nothing is sent automatically." onPress={onOpenSignInSupport} style={styles.agentOnboardingButton}>
            <Text style={styles.agentOnboardingText}>Can’t sign in? Get help</Text>
          </Pressable>
          <Text style={styles.signInFootnote}>Need to request account deletion? Enter the account email above so it can be included in your request.</Text>
          <Pressable accessibilityRole="button" accessibilityLabel={accountDeletionRequestBusy ? 'Opening account deletion request email' : 'Request account deletion'} accessibilityHint="Opens an email draft to HomeOfferFlow support. Review and send it yourself; this does not delete your account automatically." accessibilityState={{ disabled: accountDeletionRequestBusy, busy: accountDeletionRequestBusy }} disabled={accountDeletionRequestBusy} onPress={requestAccountDeletion} style={[styles.agentOnboardingButton, accountDeletionRequestBusy && styles.disabled]}>
            <Text accessibilityLiveRegion="polite" style={styles.agentOnboardingText}>{accountDeletionRequestBusy ? 'Opening email…' : 'Request account deletion'}</Text>
          </Pressable>
          {!!accountDeletionRequestMessage && <Text accessibilityLiveRegion="polite" style={styles.message}>{accountDeletionRequestMessage}</Text>}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function SampleWorkspaceScreen({ onBackToSignIn, onOpenAgentOnboarding, onOpenSignInSupport }) {
  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="light-content" />
      <ScrollView contentContainerStyle={styles.sampleWorkspaceContent}>
        <Text style={styles.eyebrow}>HOME OFFER FLOW</Text>
        <Text accessibilityRole="header" style={styles.sampleWorkspaceTitle}>Sample agent workspace</Text>
        <View accessibilityRole="summary" style={styles.sampleWorkspaceNotice}>
          <Text style={styles.sampleWorkspaceNoticeTitle}>Fictional example data</Text>
          <Text style={styles.sampleWorkspaceNoticeText}>Nothing here is saved, shared, or sent. Sign in to see your own workspace.</Text>
        </View>
        <Text accessibilityRole="header" style={styles.sampleWorkspaceSectionTitle}>Recent offers</Text>
        {SAMPLE_WORKSPACE_OFFERS.map(offer => (
          <View key={offer.id} style={styles.offerCard}>
            <View style={styles.offerTopLine}>
              <View style={styles.sampleWorkspaceOfferHeading}>
                <Text style={styles.offerAddress}>Sample home · {offer.market}</Text>
                <Text style={styles.offerBuyer}>Buyer: {offer.client}</Text>
              </View>
              <View style={styles.sampleWorkspaceStatus}>
                <Text style={styles.sampleWorkspaceStatusText}>{offer.status}</Text>
              </View>
            </View>
            <Text style={styles.sampleWorkspaceProgress}>{offer.progress}</Text>
            <View style={styles.offerBottomLine}>
              <Text style={styles.offerPrice}>{offer.price}</Text>
              <Text style={styles.offerDate}>Example only</Text>
            </View>
          </View>
        ))}
        <Pressable accessibilityRole="button" accessibilityLabel="Back to sign in" onPress={onBackToSignIn} style={styles.primaryButton}>
          <Text style={styles.primaryButtonText}>Back to sign in</Text>
        </Pressable>
        <AgentOnboardingButton onOpen={onOpenAgentOnboarding} />
        <Pressable accessibilityRole="button" accessibilityLabel="Open HomeOfferFlow support for sign-in help" accessibilityHint="Shows sign-in help inside HomeOfferFlow. Nothing is sent automatically." onPress={onOpenSignInSupport} style={styles.agentOnboardingButton}>
          <Text style={styles.agentOnboardingText}>Need help signing in?</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const NativeAppleRecoveryCard=createAppleRecoveryCard({React,View,Text,Pressable,colors});
const NativeApplePlansCard=createApplePlansCard({React,View,Text,Pressable,colors});
const NativeGoogleRecoveryCard=createGoogleRecoveryCard({React,View,Text,Pressable,colors});
const NativeGooglePlansCard=createGooglePlansCard({React,View,Text,Pressable,colors});
const NativeBillingHistoryCard=createBillingHistoryCard({React,View,Text,Pressable,colors});
const NativeBillingCancellationCard=createBillingCancellationCard({React,View,Text,Pressable,colors});
const NativePacketUsageCard=createPacketUsageCard({React,View,Text,Pressable,colors});

function ProfileScreen({ workspace, workspaceLoadState, sessionActionBusy, sessionActionKind, onSignOut, onRevokeSessions, onRefresh, onIabsLoad, onIabsChoose, onIabsUpload, onIabsRemove, onIabsOpenPdf, onSaveProfile, onLoadPacketUsage, onLoadBillingCancellation, onConfirmBillingCancellation, onLoadBillingHistory, onLoadAppleRecoveryOptions, onRecoverApplePurchase, onRecoverApplePending, onLoadApplePlans, onLoadGoogleRecoveryOptions, onLoadGooglePlans, onRecoverGooglePurchase, onOpenBillingPdf, onClearBillingPdf, onOpenContractReview, onOpenSupport, onOpenPrivacyPolicy, onRequestAccountDeletion, onProfileEditDirtyChange }) {
  const [editingProfile, setEditingProfile] = useState(false);
  const [profileDraft, setProfileDraft] = useState({});
  const [profileSaving, setProfileSaving] = useState(false);
  const profileSaveInFlightRef = useRef(false);
  const [profileMessage, setProfileMessage] = useState('');
  const [accountDeletionMessage, setAccountDeletionMessage] = useState('');
  const [requestingAccountDeletion, setRequestingAccountDeletion] = useState(false);
  const accountDeletionOpenLockRef = useRef(false);
  const profileInputRefs = useRef({});
  const profileInitialValuesRef = useRef({});
  const profile = workspace.profile || {};
  const retryingWorkspace = workspaceLoadState === 'refreshing';
  const profileDisplay = getProfessionalProfileDisplay(profile, workspace.account.email);
  const profileSetup = getProfessionalProfileSetup(profile, workspace.account.email);
  const profileFields = [
    ['agent_name', 'Full name', 'default'], ['license_number', 'License number', 'default'],
    ['agent_email', 'Business email', 'email-address'], ['agent_phone', 'Phone', 'phone-pad']
  ];
  useEffect(() => {
    if (!editingProfile || workspaceLoadState === 'ready') return;
    Keyboard.dismiss();
    setEditingProfile(false);
    setProfileDraft({});
    onProfileEditDirtyChange(false);
    setProfileMessage('Your profile is refreshing, so your unsaved changes were not saved. Refresh your account information, then reopen the profile.');
  }, [editingProfile, workspaceLoadState]);
  const rows = [
    ['Email', profileDisplay.email],
    ['Phone', profileDisplay.phone],
    ['Brokerage', profileDisplay.brokerage],
    ['License', profileDisplay.license]
  ].filter(([, value]) => String(value || '').trim());

  const beginProfileEdit = () => {
    if (workspaceLoadState !== 'ready') return;
    const draft = {
      agent_name: profile.agent_name || '',
      license_number: profile.license_number || '',
      agent_email: profile.agent_email || workspace.account.email || '',
      agent_phone: profile.agent_phone || ''
    };
    profileInitialValuesRef.current = draft;
    setProfileDraft(draft);
    onProfileEditDirtyChange(false);
    setProfileMessage('');
    setEditingProfile(true);
  };
  const changeProfileField = (field, value) => {
    const next = { ...profileDraft, [field]: value };
    setProfileDraft(next);
    onProfileEditDirtyChange(hasProfessionalProfileChanges(next, profileInitialValuesRef.current));
  };
  const submitProfile = async () => {
    if (profileSaveInFlightRef.current) return;
    if (workspaceLoadState !== 'ready') {
      setProfileMessage('Refresh your account information before saving profile changes.');
      return;
    }
    profileSaveInFlightRef.current = true;
    setProfileSaving(true);
    setProfileMessage('');
    try {
      const saved = await onSaveProfile(profileDraft);
      Keyboard.dismiss();
      setProfileDraft({ ...profileDraft, ...saved });
      setEditingProfile(false);
      onProfileEditDirtyChange(false);
      setProfileMessage('Profile saved.');
    } catch (error) {
      const firstInvalidField = profileFields.find(([, label]) => error?.fields?.includes(label.toLowerCase()))?.[0];
      if (firstInvalidField) profileInputRefs.current[firstInvalidField]?.focus();
      setProfileMessage(describeProfessionalProfileSaveError(error));
    } finally {
      profileSaveInFlightRef.current = false;
      setProfileSaving(false);
    }
  };
  const requestAccountDeletion = async () => {
    if (accountDeletionOpenLockRef.current) return;
    accountDeletionOpenLockRef.current = true;
    setRequestingAccountDeletion(true);
    setAccountDeletionMessage('');
    try {
      await onRequestAccountDeletion(workspace.account.email);
    } catch {
      setAccountDeletionMessage('Your email app could not be opened. Email support@homeofferflow.com with the subject “Privacy Request” to request account deletion.');
    } finally {
      accountDeletionOpenLockRef.current = false;
      setRequestingAccountDeletion(false);
    }
  };


  return (
    <ScrollView
      contentContainerStyle={styles.profileContent}
      keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={workspaceLoadState === 'refreshing'} onRefresh={onRefresh} tintColor={colors.accent} />}
    >
      {workspaceLoadState === 'refreshing' && (
        <Text accessibilityLiveRegion="polite" style={styles.profileRefreshNote}>Refreshing your account information…</Text>
      )}
      <View style={styles.profileCard}>
        <View style={styles.avatar}><Text style={styles.avatarText}>{String(profileDisplay.name || workspace.account.email || 'A').trim().charAt(0).toUpperCase()}</Text></View>
        <Text accessibilityRole="header" style={styles.profileName}>{profileDisplay.name || 'Agent profile'}</Text>
        <Text style={styles.profileCaption}>Your account information</Text>
        {rows.map(([label, value]) => (
          <View key={label} style={styles.profileRow}>
            <Text style={styles.profileLabel}>{label}</Text>
            <Text style={styles.profileValue}>{value}</Text>
          </View>
        ))}
        {editingProfile ? (
          <View style={styles.profileEditor}>
            <Text style={styles.iabsStatus}>All four fields are required to complete your profile. Brokerage and team details are optional.</Text>
            {profileFields.map(([field, label, keyboardType], index) => (
              <View key={field} style={styles.profileInputGroup}>
                <Text style={styles.fieldLabel}>{label}</Text>
                <TextInput ref={(input) => { if (input) profileInputRefs.current[field] = input; else delete profileInputRefs.current[field]; }} accessibilityLabel={label} autoCapitalize={field === 'agent_email' ? 'none' : 'words'} autoComplete={field === 'agent_name' ? 'name' : field === 'agent_email' ? 'email' : field === 'agent_phone' ? 'tel' : 'off'} keyboardType={keyboardType} value={profileDraft[field] || ''} onChangeText={(value) => { changeProfileField(field, value); setProfileMessage(''); }} onSubmitEditing={() => {
                  const nextField = profileFields[index + 1]?.[0];
                  if (nextField) profileInputRefs.current[nextField]?.focus();
                  else Keyboard.dismiss();
                }} editable={!profileSaving} style={styles.profileInput} returnKeyType={index === profileFields.length - 1 ? 'done' : 'next'} />
              </View>
            ))}
            {!!profileMessage && <Text accessibilityLiveRegion="polite" style={styles.iabsStatus}>{profileMessage}</Text>}
            <Pressable accessibilityRole="button" accessibilityState={{ disabled: profileSaving, busy: profileSaving }} disabled={profileSaving} onPress={submitProfile} style={[styles.primaryButton, profileSaving && styles.disabled]}><Text style={styles.primaryButtonText}>{profileSaving ? 'Saving…' : 'Save profile'}</Text></Pressable>
            <Pressable accessibilityRole="button" disabled={profileSaving} onPress={() => { Keyboard.dismiss(); setEditingProfile(false); onProfileEditDirtyChange(false); setProfileMessage(''); }} style={styles.profileCancel}><Text style={styles.iabsWebActionText}>Cancel</Text></Pressable>
          </View>
        ) : workspaceLoadState === 'ready' && !profileSetup.complete && (
          <View style={styles.profileSetupPrompt}>
            <Text style={styles.iabsStatus}>Add your {describeMissingProfessionalProfileFields(profileSetup.missing)} to finish your profile and make repeat offers faster. Brokerage and team details are optional.</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Complete your professional profile" accessibilityHint="Enter your professional details in the app." onPress={beginProfileEdit} style={styles.iabsWebAction}>
              <Text style={styles.iabsWebActionText}>Complete professional profile</Text>
            </Pressable>
          </View>
        )}
        {!editingProfile && workspaceLoadState === 'ready' && profileSetup.complete && (
          <Pressable accessibilityRole="button" accessibilityHint="Edit your professional details in the app." onPress={beginProfileEdit} style={styles.iabsWebAction}>
            <Text style={styles.iabsWebActionText}>Edit professional profile</Text>
          </Pressable>
        )}
        {!editingProfile && workspaceLoadState !== 'ready' && workspaceLoadState !== 'stale' && (
          <View style={styles.profileSetupPrompt}>
            <Text style={styles.iabsStatus}>Refresh your account information before editing your professional profile.</Text>
            <Pressable accessibilityRole="button" accessibilityLabel={workspaceLoadState === 'refreshing' || workspaceLoadState === 'loading' ? 'Refreshing account information' : 'Refresh account information'} accessibilityState={{ disabled: workspaceLoadState === 'refreshing' || workspaceLoadState === 'loading', busy: workspaceLoadState === 'refreshing' || workspaceLoadState === 'loading' }} disabled={workspaceLoadState === 'refreshing' || workspaceLoadState === 'loading'} onPress={onRefresh} style={styles.iabsWebAction}>
              <Text style={styles.iabsWebActionText}>{workspaceLoadState === 'refreshing' || workspaceLoadState === 'loading' ? 'Refreshing…' : 'Try again'}</Text>
            </Pressable>
          </View>
        )}
        {!editingProfile && !!profileMessage && <Text accessibilityLiveRegion="polite" style={styles.iabsStatus}>{profileMessage}</Text>}
      </View>
      <NativeIabsCard onLoad={onIabsLoad} onChoose={onIabsChoose} onUpload={onIabsUpload} onRemove={onIabsRemove} onOpenPdf={onIabsOpenPdf} onChanged={onRefresh} />
      <View style={styles.profileCard}>
        <Text accessibilityRole="header" style={styles.iabsTitle}>Plan and access</Text>
        {workspaceLoadState === 'loading' ? <Text style={styles.iabsStatus}>Checking your current access…</Text> : workspace.subscriptionLoadError ? (
          <>
            <Text accessibilityLiveRegion="polite" style={styles.iabsStatus}>{workspace.subscription ? 'We couldn’t refresh access details. Showing the last loaded information.' : 'We couldn’t check your plan.'}</Text>
            {workspace.subscription && (
              <>
                {shouldDisplaySubscriptionPlan(workspace.subscription.status) && (
                  <View style={styles.profileRow}><Text style={styles.profileLabel}>Plan</Text><Text style={styles.profileValue}>{displaySubscriptionPlan(workspace.subscription.plan)}</Text></View>
                )}
                <View style={styles.profileRow}><Text style={styles.profileLabel}>Access</Text><Text style={styles.profileValue}>{displaySubscriptionAccess(workspace.subscription.status)}</Text></View>
                <SubscriptionDateDetails subscription={workspace.subscription} />
              </>
            )}
            <Pressable accessibilityRole="button" accessibilityLabel={retryingWorkspace ? 'Checking plan and access status' : 'Retry plan and access status'} accessibilityHint="Checks your current HomeOfferFlow access." accessibilityState={{ disabled: retryingWorkspace, busy: retryingWorkspace }} disabled={retryingWorkspace} onPress={onRefresh} style={[styles.smallAction, retryingWorkspace && styles.disabled]}><Text style={styles.smallActionText}>{retryingWorkspace ? 'Checking…' : 'Try again'}</Text></Pressable>
          </>
        ) : workspace.subscription ? (
          <>
            {shouldDisplaySubscriptionPlan(workspace.subscription.status) && (
              <View style={styles.profileRow}><Text style={styles.profileLabel}>Plan</Text><Text style={styles.profileValue}>{displaySubscriptionPlan(workspace.subscription.plan)}</Text></View>
            )}
            <View style={styles.profileRow}><Text style={styles.profileLabel}>Access</Text><Text style={styles.profileValue}>{displaySubscriptionAccess(workspace.subscription.status)}</Text></View>
                <SubscriptionDateDetails subscription={workspace.subscription} />
          </>
        ) : <Text style={styles.iabsStatus}>No plan details are available yet. Pull down to refresh your account information.</Text>}
        {Platform.OS === 'ios' && <NativeApplePlansCard key={workspace.account.userId} onLoad={onLoadApplePlans} disabled={editingProfile || sessionActionBusy || retryingWorkspace} />}
        {Platform.OS === 'ios' && <NativeAppleRecoveryCard key={workspace.account.userId} onLoadOptions={onLoadAppleRecoveryOptions} onRecover={onRecoverApplePurchase} onRecoverPending={onRecoverApplePending} disabled={editingProfile || sessionActionBusy || retryingWorkspace} />}
        {Platform.OS === 'android' && <NativeGooglePlansCard key={workspace.account.userId} onLoad={onLoadGooglePlans} disabled={editingProfile || sessionActionBusy || retryingWorkspace} />}
        {Platform.OS === 'android' && <NativeGoogleRecoveryCard key={workspace.account.userId} onLoadOptions={onLoadGoogleRecoveryOptions} onRecover={onRecoverGooglePurchase} disabled={editingProfile || sessionActionBusy || retryingWorkspace} />}
        <NativePacketUsageCard key={workspace.account.userId} onLoad={onLoadPacketUsage} />
        <NativeBillingCancellationCard key={workspace.account.userId} onLoad={onLoadBillingCancellation} onConfirm={onConfirmBillingCancellation} />
        <NativeBillingHistoryCard key={workspace.account.userId} onLoad={onLoadBillingHistory} onOpenPdf={onOpenBillingPdf} onClearPdf={onClearBillingPdf} />

      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={sessionActionKind === 'local' ? 'Signing out of this device' : 'Sign out of this device'} accessibilityState={{ disabled: sessionActionBusy, busy: sessionActionKind === 'local' }} disabled={sessionActionBusy} onPress={onSignOut} style={({ pressed }) => [styles.outlineButton, pressed && styles.pressed, sessionActionBusy && styles.disabled]}>
        <Text style={styles.outlineButtonText}>{sessionActionKind === 'local' ? 'Signing out…' : 'Sign out of this device'}</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={sessionActionKind === 'global' ? 'Signing out on all devices' : 'Sign out on all devices'} accessibilityHint="Signs you out here and revokes refresh sessions across your account. Existing access tokens may remain valid until they expire." accessibilityState={{ disabled: sessionActionBusy, busy: sessionActionKind === 'global' }} disabled={sessionActionBusy} onPress={onRevokeSessions} style={({ pressed }) => [styles.revokeSessionsButton, pressed && styles.pressed, sessionActionBusy && styles.disabled]}>
        <Text style={styles.revokeSessionsText}>{sessionActionKind === 'global' ? 'Signing out everywhere…' : 'Sign out on all devices'}</Text>
      </Pressable>
      <Text style={styles.profileFootnote}>Your offers and signing status stay with your HomeOfferFlow account.</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Review an uploaded contract" accessibilityHint="Choose and review a PDF inside HomeOfferFlow." onPress={onOpenContractReview} style={styles.profilePolicyLink}>
        <Text style={styles.policyLink}>Review an uploaded contract</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityHint="Opens support inside HomeOfferFlow for document, signing, or account questions." onPress={onOpenSupport} style={styles.profilePolicyLink}>
        <Text style={styles.policyLink}>Get help or request a form</Text>
      </Pressable>
      <Pressable accessibilityRole="link" onPress={onOpenPrivacyPolicy} style={styles.profilePolicyLink}>
        <Text style={styles.policyLink}>Privacy Policy</Text>
      </Pressable>
      <Text style={styles.profileFootnote}>To request account deletion, open a prepared email and review it before sending. Deletion requests are handled under the Privacy Policy.</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={requestingAccountDeletion ? 'Opening account deletion request email' : 'Request account deletion'} accessibilityHint="Opens an email draft to HomeOfferFlow support. Review and send it yourself; this does not delete your account automatically." accessibilityState={{ disabled: requestingAccountDeletion, busy: requestingAccountDeletion }} disabled={requestingAccountDeletion} onPress={requestAccountDeletion} style={[styles.profilePolicyLink, requestingAccountDeletion && styles.disabled]}>
        <Text accessibilityLiveRegion="polite" style={styles.policyLink}>{requestingAccountDeletion ? 'Opening email…' : 'Request account deletion'}</Text>
      </Pressable>
      {!!accountDeletionMessage && <Text accessibilityLiveRegion="polite" style={styles.iabsStatus}>{accountDeletionMessage}</Text>}
    </ScrollView>
  );
}

function OfferDraftEditor({ session, offer, onCancel, onRefresh, onSaved, onContinue, savedOfferMutationsAllowed }) {
  const createRequestIdRef = useRef('');
  const offerPriceInputRef = useRef(null);
  const coBuyerInputRef = useRef(null);
  const saveInFlightRef = useRef(false);
  if (!offer?.id && !createRequestIdRef.current) createRequestIdRef.current = createDraftRequestId();
  const initialDraftRef = useRef({
    buyerName: offer?.buyer_name || '',
    coBuyerName: offer?.buyer2_name || '',
    offerPrice: formatDraftPriceForEntry(offer?.offer_price)
  });
  const [buyerName, setBuyerName] = useState(initialDraftRef.current.buyerName);
  const [coBuyerName, setCoBuyerName] = useState(initialDraftRef.current.coBuyerName);
  const [offerPrice, setOfferPrice] = useState(initialDraftRef.current.offerPrice);
  const [busy, setBusy] = useState(false);
  const [saveUnconfirmed, setSaveUnconfirmed] = useState(false);
  const [saveRetryBlocked, setSaveRetryBlocked] = useState(false);
  const [error, setError] = useState('');
  const [savedDraft, setSavedDraft] = useState(null);
  const draftFieldsDisabled = busy || saveUnconfirmed || (!!offer?.id && !savedOfferMutationsAllowed);
  const requestClose = () => requestOfferDraftClose({
    Alert,
    onClose: onCancel,
    onRefresh,
    busy: busy || saveInFlightRef.current,
    saved: !!savedDraft,
    saveUnconfirmed,
    initialBuyerName: initialDraftRef.current.buyerName,
    buyerName,
    initialCoBuyerName: initialDraftRef.current.coBuyerName,
    coBuyerName,
    initialOfferPrice: initialDraftRef.current.offerPrice,
    offerPrice
  });

  const save = () => runSingleFlightAction(saveInFlightRef, async () => {
    if (offer?.id && !savedOfferMutationsAllowed) return;
    Keyboard.dismiss();
    setBusy(true);
    setError('');
    try {
      const draft = await saveOfferDraftWithSessionRefresh({
        accessToken: session.access_token,
        auth: supabase.auth,
        expectedUserId: session.user?.id,
        offerId: offer?.id || null,
        expectedLastUpdated: offer?.id ? (offer.last_updated ?? null) : undefined,
        clientRequestId: createRequestIdRef.current,
        offer: { buyer_name: buyerName, buyer2_name: coBuyerName, offer_price: offerPrice }
      });
      setSavedDraft(draft);
      onSaved(draft);
    } catch (cause) {
      const authFeedback = draftSaveAuthenticationFeedback(cause);
      if (authFeedback) {
        setError(authFeedback);
      } else if (cause?.code === 'offer_prepared') {
        setError('This offer is already prepared. Open it in HomeOfferFlow to review it or make a copy.');
      } else if (cause?.code === 'offer_draft_conflict') {
        setSaveUnconfirmed(true);
        setSaveRetryBlocked(true);
        setError('This draft changed after you opened it. Your changes were not saved. Close and refresh offers, then reopen the latest draft.');
      } else if (cause?.code === 'draft_request_conflict') {
        setSaveUnconfirmed(true);
        setSaveRetryBlocked(true);
        setError(cause.message);
      } else if (cause?.code === 'invalid_draft') {
        setError(cause.message);
      } else if (!cause?.status || cause.status >= 500) {
        setSaveUnconfirmed(true);
        setSaveRetryBlocked(false);
        setError(offer?.id
          ? 'We couldn’t confirm whether this draft saved. Close and refresh your offers to check for it before trying again.'
          : 'We couldn’t confirm whether this draft saved. You can retry this same save, or close and refresh offers to check whether it arrived.');
      } else {
        setError('We couldn’t save this draft. Check your connection and try again.');
      }
    } finally {
      setBusy(false);
    }
  });

  const continuation = quickDraftContinuation(offer, savedDraft);
  return (
    <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={requestClose}>
      <SafeAreaView style={styles.draftEditorSafeArea}>
        {savedDraft ? (
          <View style={styles.draftEditorSuccess}>
            <Text accessibilityRole="header" style={styles.draftEditorTitle}>Draft saved</Text>
            <Text accessibilityLiveRegion="polite" style={styles.draftEditorDescription}>{continuation.description}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel={continuation.buttonLabel} onPress={() => onContinue(savedDraft)} style={styles.draftEditorPrimaryButton}><Text style={styles.primaryButtonText}>{continuation.buttonLabel}</Text></Pressable>
            <Pressable accessibilityRole="button" onPress={onCancel} style={styles.draftEditorSecondaryButton}><Text style={styles.draftEditorSecondaryText}>Done</Text></Pressable>
          </View>
        ) : (
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.draftEditorKeyboard}>
            <ScrollView contentContainerStyle={styles.draftEditorContent} keyboardShouldPersistTaps="handled">
              <Text style={styles.headerEyebrow}>HOME OFFER FLOW</Text>
              <Text accessibilityRole="header" style={styles.draftEditorTitle}>{offer?.id ? 'Edit offer draft' : 'Create offer draft'}</Text>
              <Text style={styles.draftEditorDescription}>Save the buyer, optional co-buyer, and price here. Add or confirm the property address in HomeOfferFlow, where Google address suggestions are available.</Text>
              <Text style={styles.fieldLabel}>Property address</Text>
              <View accessibilityLabel={`Property address: ${offer?.property_address || 'Add this in HomeOfferFlow'}`} style={styles.draftEditorReadOnlyField}>
                <Text style={styles.draftEditorReadOnlyText}>{offer?.property_address || 'Add this in HomeOfferFlow'}</Text>
              </View>
              <Text style={styles.fieldLabel}>Buyer name</Text>
              <TextInput accessibilityLabel="Buyer name" accessibilityState={{ disabled: draftFieldsDisabled }} autoCapitalize="words" autoCorrect={false} editable={!draftFieldsDisabled} maxLength={MAX_BUYER_NAME_LENGTH} onChangeText={setBuyerName} onSubmitEditing={() => coBuyerInputRef.current?.focus()} placeholder="Buyer’s full name" placeholderTextColor={colors.muted} returnKeyType="next" style={styles.draftEditorInput} value={buyerName} />
              <Text style={styles.fieldLabel}>Co-buyer name <Text style={styles.optionalField}>(optional)</Text></Text>
              <TextInput ref={coBuyerInputRef} accessibilityLabel="Co-buyer name, optional" accessibilityState={{ disabled: draftFieldsDisabled }} autoCapitalize="words" autoCorrect={false} editable={!draftFieldsDisabled} maxLength={MAX_BUYER_NAME_LENGTH} onChangeText={setCoBuyerName} onSubmitEditing={() => offerPriceInputRef.current?.focus()} placeholder="Co-buyer’s full name" placeholderTextColor={colors.muted} returnKeyType="next" style={styles.draftEditorInput} value={coBuyerName} />
              <Text style={styles.fieldLabel}>Offer price <Text style={styles.optionalField}>(optional, USD)</Text></Text>
              <TextInput ref={offerPriceInputRef} accessibilityLabel="Offer price in US dollars, optional" accessibilityState={{ disabled: draftFieldsDisabled }} editable={!draftFieldsDisabled} keyboardType="decimal-pad" onBlur={() => setOfferPrice((value) => formatDraftPriceForEntry(value))} onChangeText={setOfferPrice} onFocus={() => setOfferPrice((value) => unformatDraftPriceForEntry(value))} onSubmitEditing={() => Keyboard.dismiss()} placeholder="e.g. 425,000" placeholderTextColor={colors.muted} returnKeyType="done" style={styles.draftEditorInput} value={offerPrice} />
              {!!error && <Text accessibilityLiveRegion="polite" style={styles.draftEditorError}>{error}</Text>}
              {offer?.id && !savedOfferMutationsAllowed && <Text accessibilityLiveRegion="polite" style={styles.draftEditorNotice}>This saved draft may be out of date. Close this editor, refresh offers, then reopen the latest draft before editing.</Text>}
              {offer?.id && <Pressable accessibilityRole="button" onPress={() => onContinue(offer)} style={styles.draftEditorSecondaryButton}><Text style={styles.draftEditorSecondaryText}>Open full offer in HomeOfferFlow</Text></Pressable>}
              {saveUnconfirmed ? (
                <>
                  {!offer?.id && !saveRetryBlocked && <Pressable accessibilityRole="button" accessibilityLabel={busy ? 'Retrying draft save' : 'Retry draft save'} accessibilityState={{ disabled: busy, busy }} disabled={busy} onPress={save} style={[styles.draftEditorPrimaryButton, busy && styles.disabled]}>
                    {busy ? (
                      <View style={styles.signInSubmitContent}><ActivityIndicator color={colors.accentText} /><Text style={styles.primaryButtonText}>Retrying save…</Text></View>
                    ) : <Text style={styles.primaryButtonText}>Retry save</Text>}
                  </Pressable>}
                  <Pressable accessibilityRole="button" accessibilityHint="Closes this form and refreshes your saved offers so you can check whether the draft was saved." onPress={() => { onCancel(); onRefresh(); }} style={!offer?.id && !saveRetryBlocked ? styles.draftEditorSecondaryButton : styles.draftEditorPrimaryButton}>
                    <Text style={!offer?.id && !saveRetryBlocked ? styles.draftEditorSecondaryText : styles.primaryButtonText}>Close and refresh offers</Text>
                  </Pressable>
                </>
              ) : (
                <Pressable accessibilityRole="button" accessibilityLabel={busy ? 'Saving draft' : offer?.id && !savedOfferMutationsAllowed ? 'Reopen latest draft before saving' : 'Save draft'} accessibilityHint={offer?.id && !savedOfferMutationsAllowed ? 'Close this editor, refresh offers, then reopen the latest draft before making changes.' : undefined} accessibilityState={{ disabled: busy || (!!offer?.id && !savedOfferMutationsAllowed), busy }} disabled={busy || (!!offer?.id && !savedOfferMutationsAllowed)} onPress={save} style={[styles.draftEditorPrimaryButton, (busy || (!!offer?.id && !savedOfferMutationsAllowed)) && styles.disabled]}>
                  {busy ? (
                    <View style={styles.signInSubmitContent}>
                      <ActivityIndicator color={colors.accentText} />
                      <Text style={styles.primaryButtonText}>Saving draft…</Text>
                    </View>
                  ) : <Text style={styles.primaryButtonText}>Save draft</Text>}
                </Pressable>
              )}
              <Pressable accessibilityRole="button" disabled={busy} onPress={requestClose} style={styles.draftEditorSecondaryButton}><Text style={styles.draftEditorSecondaryText}>Cancel</Text></Pressable>
            </ScrollView>
          </KeyboardAvoidingView>
        )}
      </SafeAreaView>
    </Modal>
  );
}

function LoadMoreOffersControl({ loading, error, onPress }) {
  return (
    <View style={styles.loadMoreOffersWrap}>
      {error ? (
        <>
          <Text accessibilityLiveRegion="polite" style={styles.moreOffersError}>{error}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Retry loading older offers" accessibilityHint="Loads the next page of saved offers." onPress={onPress} style={styles.loadMoreOffersButton}><Text style={styles.loadMoreOffersText}>Try again</Text></Pressable>
        </>
      ) : loading ? (
        <View accessibilityLiveRegion="polite" style={styles.loadMoreOffersProgress}><ActivityIndicator color={colors.accent} /><Text style={styles.activityMeta}>Loading older offers…</Text></View>
      ) : (
        <Pressable accessibilityRole="button" accessibilityHint="Loads the next page of your saved offers." onPress={onPress} style={styles.loadMoreOffersButton}><Text style={styles.loadMoreOffersText}>Load older offers</Text></Pressable>
      )}
    </View>
  );
}

function LoadMoreOfferSearchMatchesControl({ loading, error, onPress }) {
  return (
    <View style={styles.loadMoreOffersWrap}>
      {error && <Text accessibilityLiveRegion="polite" style={styles.moreOffersError}>{error}</Text>}
      <Pressable accessibilityRole="button" accessibilityLabel={loading ? 'Loading more offer search matches' : error ? 'Retry loading more offer search matches' : 'Load more offer search matches'} accessibilityHint="Adds the next set of saved offers matching your search." accessibilityState={{ disabled: loading, busy: loading }} disabled={loading} onPress={onPress} style={[styles.loadMoreOffersButton, loading && styles.disabled]}>
        <Text accessibilityLiveRegion="polite" style={styles.loadMoreOffersText}>{loading ? 'Loading more matches…' : error ? 'Try again' : 'Load more matches'}</Text>
      </Pressable>
    </View>
  );
}

function WorkspaceScreen({ session, workspace, loading, loadError, hasLoadedWorkspace, workspaceLoadedAt, onRefresh, onRefreshProfile, onLoadMoreOffers, loadingMoreOffers, moreOffersError, onSearchOlderOffers, onRefreshStatus, onDownloadCompletedPdf, onOpenUnsignedPdf, onLoadActivity, onOpenOffer, onContinueOffer, onReuseTerms, onDuplicateOffer, onCopiedOfferVisible, onStartOffer, onOpenGuidedForms, onOpenAmendment, onOpenContractTimeline, amendmentAvailable=false, onOpenRepresentation, onOpenListingTools, onOpenDisclosures, onLoadPreparedDocuments, onOpenPreparedDocumentPdf, onReviewPreparedAgreement, sessionActionBusy, sessionActionKind, onSignOut, onRevokeSessions, onIabsLoad, onIabsChoose, onIabsUpload, onIabsRemove, onIabsOpenPdf, onSaveProfile, onLoadPacketUsage, onLoadBillingCancellation, onConfirmBillingCancellation, onLoadBillingHistory, onLoadAppleRecoveryOptions, onRecoverApplePurchase, onRecoverApplePending, onLoadApplePlans, onLoadGoogleRecoveryOptions, onLoadGooglePlans, onRecoverGooglePurchase, onOpenBillingPdf, onClearBillingPdf, onOpenContractReview, onOpenSupport, onOpenPrivacyPolicy, onRequestAccountDeletion }) {
  const [tab, setTab] = useState('offers');
  const initialProfileOwner=useRef(null);
  useEffect(()=>{
    const account=workspace.account;
    if(account?.newAccount===true&&account.userId&&initialProfileOwner.current!==account.userId&&!getProfessionalProfileSetup(workspace.profile,account.email).complete){
      initialProfileOwner.current=account.userId;setTab('profile');
    }
  },[workspace.account,workspace.profile]);
  const [offerReview, setOfferReview] = useState(null);
  const offerReviewGateRef = useRef(null);
  if (!offerReviewGateRef.current) offerReviewGateRef.current = createOfferReviewRequestGate();
  const closeOfferReview = useCallback(() => { offerReviewGateRef.current.close(); setOfferReview(null); }, []);
  useEffect(() => () => offerReviewGateRef.current.close(), []);
  const openOfferReview = async (offer) => {
    const request = offerReviewGateRef.current.begin();
    setOfferReview({ status: 'loading', offer, request });
    try {
      const detail = await onOpenOffer(offer);
      if (offerReviewGateRef.current.isCurrent(request)) setOfferReview({ status: 'ready', offer, detail, request });
    } catch (error) {
      if (offerReviewGateRef.current.isCurrent(request)) setOfferReview({ status: 'error', offer, request, error: error.message || 'This offer could not be loaded. Try again.' });
    }
  };
  const duplicateOfferInApp = async (offer) => {
    const copy = await onDuplicateOffer(offer);
    if (!copy?.id) return;
    clearOfferSearch(); setOfferStatusFilter('all');
    await openOfferReview({ id: copy.id, copiedFromOfferId: copy.copiedFromOfferId, justCopied: true });
  };

  const [profileEditDirty, setProfileEditDirty] = useState(false);
  const [profileSetupNudgeDismissed, setProfileSetupNudgeDismissed] = useState(false);
  const recentOffersHeadingRef = useRef(null);
  const [offerSearch, setOfferSearch] = useState('');
  const [offerStatusFilter, setOfferStatusFilter] = useState('all');
  const offerSearchInputRef = useRef(null);
  const [olderOfferSearch, setOlderOfferSearch] = useState(null);
  const [olderOfferSearchLoading, setOlderOfferSearchLoading] = useState(false);
  const [olderOfferSearchError, setOlderOfferSearchError] = useState('');
  const olderOfferSearchRequestRef = useRef(0);
  const olderOfferSearchBusyRef = useRef(false);
  const [startingOffer, setStartingOffer] = useState(false);
  const startOfferLockRef = useRef(false);
  const [openingDocumentWorkflow, setOpeningDocumentWorkflow] = useState('');
  const documentWorkflowOpenLockRef = useRef(false);
  const [preparedDocumentsOpen, setPreparedDocumentsOpen] = useState(false);
  const [partnerDirectoryOpen,setPartnerDirectoryOpen]=useState(false);
  const [draftEditorOpen, setDraftEditorOpen] = useState(false);
  const [draftEditorOffer, setDraftEditorOffer] = useState(null);
  const [draftEditorSnapshotInvalidated, setDraftEditorSnapshotInvalidated] = useState(false);
  const workspaceLoadState = getWorkspaceLoadState({ loading, loadError, hasLoadedWorkspace });
  const workspaceRefreshTime = formatWorkspaceRefreshTime(workspaceLoadedAt);
  const profileName = getProfessionalProfileDisplay(workspace.profile, workspace.account.email).name;
  const profileSetup = getProfessionalProfileSetup(workspace.profile, workspace.account.email);
  const showProfileSetupNudge = !profileSetupNudgeDismissed
    && shouldPromptProfessionalProfileCompletion(workspace.profile, workspace.account.email, workspaceLoadState);
  const title = profileName || 'Agent workspace';
  const confirmProfileEditExit = (continueAction) => {
    if (!profileEditDirty) {
      continueAction();
      return;
    }
    Keyboard.dismiss();
    Alert.alert('Discard unsaved profile changes?', 'Your profile edits have not been saved.', [
      { text: 'Keep editing', style: 'cancel' },
      { text: 'Discard changes', style: 'destructive', onPress: () => { setProfileEditDirty(false); continueAction(); } }
    ]);
  };
  const changeTab = (nextTab) => {
    if (nextTab === tab) return;
    confirmProfileEditExit(() => setTab(nextTab));
  };
  const dismissProfileSetupNudge = () => {
    setProfileSetupNudgeDismissed(true);
    requestAnimationFrame(() => {
      const heading = recentOffersHeadingRef.current;
      if (heading) AccessibilityInfo.sendAccessibilityEvent(heading, 'focus');
    });
  };
  const signOutWithProfileEditGuard = () => confirmProfileEditExit(onSignOut);
  const refreshProfileWithEditGuard = () => confirmProfileEditExit(onRefreshProfile);
  useEffect(() => {
    if (!profileEditDirty) return undefined;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      confirmProfileEditExit(() => BackHandler.exitApp());
      return true;
    });
    return () => subscription.remove();
  }, [profileEditDirty]);
  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    const announcement = getWorkspaceLoadAnnouncement(workspaceLoadState);
    if (announcement) AccessibilityInfo.announceForAccessibility(announcement);
  }, [workspaceLoadState]);
  const savedOfferMutationsAllowed = canMutateSavedOffer(workspaceLoadState);
  const draftEditorMutationsAllowed = !draftEditorOffer?.id || canMutateSavedOffer(workspaceLoadState, draftEditorSnapshotInvalidated);
  const emptyOffersCopy = getEmptyOffersCopy(workspaceLoadState);
  const completedOlderSearch = olderOfferSearch?.query === offerSearch.trim() ? olderOfferSearch : null;
  const displayOffers = mergeOfferSearchMatches(workspace.offers, completedOlderSearch?.offers);
  const visibleOffers = filterRecentOffers(displayOffers, offerSearch, offerStatusFilter);
  const searchResultsSummary = completedOlderSearch
    ? describeCompleteOfferSearchResults(visibleOffers.length, completedOlderSearch.hasMoreMatches, offerStatusFilter)
    : describeOfferSearchResults(offerSearch, visibleOffers.length, workspace.offers.length, workspace.hasMoreOffers, offerStatusFilter);
  useEffect(() => {
    if (!loading) return;
    olderOfferSearchRequestRef.current += 1;
    olderOfferSearchBusyRef.current = false;
    setOlderOfferSearch(null);
    setOlderOfferSearchLoading(false);
    setOlderOfferSearchError('');
  }, [loading]);
  const clearOfferSearch = () => {
    olderOfferSearchRequestRef.current += 1;
    olderOfferSearchBusyRef.current = false;
    setOlderOfferSearch(null);
    setOlderOfferSearchLoading(false);
    setOlderOfferSearchError('');
    setOfferSearch('');
  };
  const clearOfferFilters = () => resetOfferFiltersAndReturnFocus({
    clearSearch: clearOfferSearch,
    setStatusFilter: setOfferStatusFilter,
    searchInputRef: offerSearchInputRef,
    scheduleFrame: requestAnimationFrame,
  });
  const selectOfferStatusFilter = (statusFilter) => {
    Keyboard.dismiss();
    setOfferStatusFilter(statusFilter);
  };
  const submitOfferSearch = async () => {
    Keyboard.dismiss();
    const query = offerSearch.trim();
    if (!hasOfferSearchTokens(query) || !workspace.hasMoreOffers || olderOfferSearchBusyRef.current || completedOlderSearch) return;
    const requestId = ++olderOfferSearchRequestRef.current;
    olderOfferSearchBusyRef.current = true;
    setOlderOfferSearch(null);
    setOlderOfferSearchError('');
    setOlderOfferSearchLoading(true);
    try {
      const result = await onSearchOlderOffers(query);
      if (requestId === olderOfferSearchRequestRef.current) setOlderOfferSearch({ query, ...result });
    } catch {
      if (requestId === olderOfferSearchRequestRef.current) setOlderOfferSearchError('We couldn’t search older offers. Try Search again.');
    } finally {
      if (requestId === olderOfferSearchRequestRef.current) {
        olderOfferSearchBusyRef.current = false;
        setOlderOfferSearchLoading(false);
      }
    }
  };
  const loadMoreOlderOfferMatches = async () => {
    if (!completedOlderSearch?.hasMoreMatches || olderOfferSearchBusyRef.current) return;
    const query = completedOlderSearch.query;
    const offset = completedOlderSearch.nextOffset;
    if (!Number.isSafeInteger(offset) || offset < 0) return;
    const requestId = ++olderOfferSearchRequestRef.current;
    olderOfferSearchBusyRef.current = true;
    setOlderOfferSearchLoading(true);
    setOlderOfferSearchError('');
    try {
      const result = await onSearchOlderOffers(query, offset);
      if (requestId === olderOfferSearchRequestRef.current) {
        setOlderOfferSearch((current) => current?.query === query ? {
          ...current,
          offers: mergeOfferSearchMatches(current.offers, result.offers),
          hasMoreMatches: result.hasMoreMatches,
          nextOffset: result.nextOffset
        } : current);
      }
    } catch {
      if (requestId === olderOfferSearchRequestRef.current) setOlderOfferSearchError('We couldn’t load more matches. Try again.');
    } finally {
      if (requestId === olderOfferSearchRequestRef.current) {
        olderOfferSearchBusyRef.current = false;
        setOlderOfferSearchLoading(false);
      }
    }
  };
  const refreshOfferStatus = async (offer) => {
    const statusResult = await onRefreshStatus(offer);
    if (statusResult && typeof statusResult === 'object') {
      setOlderOfferSearch((current) => updateOfferSearchMatch(current, offer.id, statusResult));
    }
    return statusResult;
  };
  const openDisclosures = () => runSingleFlightAction(documentWorkflowOpenLockRef, async () => {
    setOpeningDocumentWorkflow('disclosures');
    try {await onOpenDisclosures();} finally {setOpeningDocumentWorkflow('');}
  });
  const openGuidedForms = () => runSingleFlightAction(documentWorkflowOpenLockRef, async () => {
    setOpeningDocumentWorkflow('forms');
    try {
      await onOpenGuidedForms();
    } finally {
      setOpeningDocumentWorkflow('');
    }
  });
  const openRepresentation = () => runSingleFlightAction(documentWorkflowOpenLockRef, async () => {
    setOpeningDocumentWorkflow('representation');
    try {
      await onOpenRepresentation();
    } finally {
      setOpeningDocumentWorkflow('');
    }
  });
  const openListingTools = () => runSingleFlightAction(documentWorkflowOpenLockRef, async () => {
    setOpeningDocumentWorkflow('listing');
    try {
      await onOpenListingTools();
    } finally {
      setOpeningDocumentWorkflow('');
    }
  });
  const openAmendment = () => runSingleFlightAction(documentWorkflowOpenLockRef, async () => {
    if(!amendmentAvailable)return false;
    setOpeningDocumentWorkflow('amendment');
    try{return await onOpenAmendment();}finally{setOpeningDocumentWorkflow('');}
  });
  const openPreparedDocuments = () => setPreparedDocumentsOpen(true);
  const openOfferStarter = () => runSingleFlightAction(startOfferLockRef, async () => {
    setStartingOffer(true);
    try {
      await onStartOffer();
    } finally {
      setStartingOffer(false);
    }
  });
  useEffect(() => {
    if (draftEditorOpen && draftEditorOffer?.id && workspaceLoadState !== 'ready') {
      setDraftEditorSnapshotInvalidated(true);
    }
  }, [draftEditorOpen, draftEditorOffer?.id, workspaceLoadState]);
  useEffect(() => {
    if (!searchResultsSummary) return undefined;
    const timer = setTimeout(() => AccessibilityInfo.announceForAccessibility(searchResultsSummary), 500);
    return () => clearTimeout(timer);
  }, [offerSearch, offerStatusFilter, searchResultsSummary]);
  if (partnerDirectoryOpen) return <NativePartnerDirectoryScreen contextKey={session.user.id} onBack={()=>setPartnerDirectoryOpen(false)} />;
  if (preparedDocumentsOpen) return <PreparedDocumentsScreen onLoadPage={onLoadPreparedDocuments} onOpenPdf={onOpenPreparedDocumentPdf} onReviewAgreement={onReviewPreparedAgreement} amendmentAvailable={amendmentAvailable} onBack={() => setPreparedDocumentsOpen(false)} />;
  if (offerReview) return <OfferReviewScreen review={offerReview} onBack={closeOfferReview} onRetry={() => openOfferReview(offerReview.offer)} onContinue={onContinueOffer} onCopiedOfferVisible={offer=>{if(offerReviewGateRef.current.isCurrent(offerReview.request))return onCopiedOfferVisible?.(offer);}} onOpenCompletedPdf={onDownloadCompletedPdf} onOpenUnsignedPdf={onOpenUnsignedPdf} onRefreshStatus={refreshOfferStatus} onOpenContractTimeline={onOpenContractTimeline} />;

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <View style={styles.headerTitleWrap}>
          <Text style={styles.headerEyebrow}>HOME OFFER FLOW</Text>
          <Text accessibilityRole="header" style={styles.headerTitle} numberOfLines={1}>{tab === 'offers' ? title : 'Profile'}</Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={sessionActionBusy ? 'Signing out' : 'Sign out'} accessibilityHint="Signs out of this device. Other signed-in devices stay active." accessibilityState={{ disabled: sessionActionBusy, busy: sessionActionBusy }} disabled={sessionActionBusy} onPress={signOutWithProfileEditGuard} style={[styles.headerSignOut, sessionActionBusy && styles.disabled]}>
          <Text accessibilityLiveRegion="polite" style={styles.headerSignOutText}>{sessionActionBusy ? 'Signing out…' : 'Sign out'}</Text>
        </Pressable>
      </View>
      <View accessibilityRole="tablist" accessibilityLabel="Agent workspace sections" style={styles.tabBar}>
        {[
          ['offers', 'Offers'],
          ['profile', 'Profile']
        ].map(([key, label]) => (
          <Pressable
            key={key}
            accessibilityRole="tab"
            accessibilityLabel={label}
            accessibilityHint={key === 'offers'
              ? 'Shows your saved offers, drafts, and signing updates.'
              : 'Shows your professional profile and account options.'}
            accessibilityState={{ selected: tab === key }}
            onPress={() => changeTab(key)}
            style={[styles.tab, tab === key && styles.activeTab]}
          >
            <Text style={[styles.tabText, tab === key && styles.activeTabText]}>{label}</Text>
          </Pressable>
        ))}
      </View>
      {workspaceLoadState === 'stale' && (
        <View accessibilityLiveRegion="polite" style={styles.staleWorkspaceNotice}>
          <View style={styles.staleWorkspaceCopy}>
            <Text style={styles.staleWorkspaceText}>Couldn’t refresh. Showing saved account information that may be out of date. Editing, copying, or reusing saved offer details is paused until refresh succeeds.</Text>
            {workspaceRefreshTime ? <Text style={styles.staleWorkspaceFreshness}>{workspaceRefreshTime}</Text> : null}
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Retry agent workspace refresh" accessibilityHint="Loads the latest offers and account information." onPress={onRefresh} style={styles.staleWorkspaceAction}><Text style={styles.smallActionText}>Try again</Text></Pressable>
        </View>
      )}
      {workspaceLoadState === 'refreshing' && (
        <View accessibilityLiveRegion="polite" style={styles.staleWorkspaceNotice}>
          <Text style={styles.staleWorkspaceText}>Checking your current account data. Editing, copying, or reusing saved offer details is paused until refresh completes.</Text>
        </View>
      )}
      {tab === 'profile' ? (
        <ProfileScreen workspace={workspace} workspaceLoadState={workspaceLoadState} sessionActionBusy={sessionActionBusy} sessionActionKind={sessionActionKind} onRefresh={refreshProfileWithEditGuard} onSignOut={signOutWithProfileEditGuard} onIabsLoad={onIabsLoad} onIabsChoose={onIabsChoose} onIabsUpload={onIabsUpload} onIabsRemove={onIabsRemove} onIabsOpenPdf={onIabsOpenPdf} onSaveProfile={onSaveProfile} onLoadPacketUsage={onLoadPacketUsage} onLoadBillingCancellation={onLoadBillingCancellation} onConfirmBillingCancellation={onConfirmBillingCancellation} onLoadBillingHistory={onLoadBillingHistory} onLoadAppleRecoveryOptions={onLoadAppleRecoveryOptions} onRecoverApplePurchase={onRecoverApplePurchase} onRecoverApplePending={onRecoverApplePending} onLoadApplePlans={onLoadApplePlans} onLoadGoogleRecoveryOptions={onLoadGoogleRecoveryOptions} onRecoverGooglePurchase={onRecoverGooglePurchase} onLoadGooglePlans={onLoadGooglePlans} onOpenBillingPdf={onOpenBillingPdf} onClearBillingPdf={onClearBillingPdf} onOpenContractReview={() => confirmProfileEditExit(onOpenContractReview)} onOpenSupport={onOpenSupport} onOpenPrivacyPolicy={onOpenPrivacyPolicy} onRequestAccountDeletion={onRequestAccountDeletion} onProfileEditDirtyChange={setProfileEditDirty} onRevokeSessions={() => confirmProfileEditExit(onRevokeSessions)} />
      ) : workspaceLoadState === 'loading' ? (
        <View style={styles.centerState}><ActivityIndicator color={colors.accent} /><Text style={styles.stateText}>Loading your offers…</Text></View>
      ) : workspaceLoadState === 'initial-error' ? (
        <View style={styles.centerState}>
          <Text style={styles.stateTitle}>Your workspace didn’t load</Text>
          <Text style={styles.stateText}>{loadError}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Retry agent workspace load" accessibilityHint="Loads your offers and account information." onPress={onRefresh} style={styles.smallAction}><Text style={styles.smallActionText}>Try again</Text></Pressable>
        </View>
      ) : (
        <FlatList
          contentContainerStyle={[styles.offerList, !workspace.offers.length && styles.emptyList]}
          data={visibleOffers} keyExtractor={(offer) => `${session.user.id}:${offer.id}`} renderItem={({ item }) => <OfferCard offer={item} onRefreshStatus={refreshOfferStatus} onDownloadCompletedPdf={onDownloadCompletedPdf} onLoadActivity={onLoadActivity} onOpenOffer={openOfferReview} onOpenContractTimeline={onOpenContractTimeline} onReuseTerms={onReuseTerms} onDuplicateOffer={duplicateOfferInApp} onEditDraft={onContinueOffer} savedOfferMutationsAllowed={savedOfferMutationsAllowed} />}
          keyboardShouldPersistTaps="handled"
          refreshControl={<RefreshControl refreshing={loading} onRefresh={onRefresh} tintColor={colors.accent} />}
          ListHeaderComponent={<View style={styles.listHeading}>
                <Text ref={recentOffersHeadingRef} accessible accessibilityRole="header" style={styles.sectionTitle}>Recent offers</Text>
            <Text style={styles.sectionCaption}>{offerSearch.trim() || offerStatusFilter !== 'all'
              ? searchResultsSummary
              : 'The latest updates from your account'}</Text>
            <View style={styles.offerQuickActions}>
              <Pressable accessibilityRole="button" accessibilityLabel="Create an offer draft in the app" accessibilityHint="Save a buyer and optional price, then add the property and continue the interview in HomeOfferFlow." onPress={() => { setDraftEditorSnapshotInvalidated(false); setDraftEditorOffer(null); setDraftEditorOpen(true); }} style={styles.startOfferButton}>
                <Text style={styles.primaryButtonText}>Create draft</Text>
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel={startingOffer ? 'Opening offer interview' : 'Start a full offer in HomeOfferFlow'} accessibilityHint="Opens HomeOfferFlow so you can choose a transaction and complete the offer interview." accessibilityState={{ disabled: startingOffer, busy: startingOffer }} disabled={startingOffer} onPress={openOfferStarter} style={[styles.startOfferSecondaryButton, startingOffer && styles.disabled]}>
                <Text accessibilityLiveRegion="polite" style={styles.startOfferSecondaryText}>{startingOffer ? 'Opening…' : 'Start an offer'}</Text>
              </Pressable>
            </View>
            {showProfileSetupNudge && (
              <View style={styles.profileSetupNudge}>
                <Text style={styles.profileSetupNudgeTitle}>Finish setting up your profile</Text>
                <Text style={styles.profileSetupNudgeText}>Add your {describeMissingProfessionalProfileFields(profileSetup.missing)} to make repeat offers faster. Brokerage and team details are optional.</Text>
                <View style={styles.profileSetupNudgeActions}>
                  <Pressable accessibilityRole="button" accessibilityLabel="Complete your professional profile" accessibilityHint="Opens your profile details so you can finish setup." onPress={() => setTab('profile')} style={styles.profileSetupNudgeAction}>
                    <Text style={styles.profileSetupNudgeActionText}>Complete profile</Text>
                  </Pressable>
                  <Pressable accessibilityRole="button" accessibilityLabel="Dismiss profile completion reminder" accessibilityHint="Hides this reminder for this session. Your profile is unchanged." onPress={dismissProfileSetupNudge} style={styles.profileSetupNudgeAction}>
                    <Text style={styles.profileSetupNudgeDismissText}>Not now</Text>
                  </Pressable>
                </View>
              </View>
            )}
            {workspace.offers.length > 0 && (
              <View style={styles.offerSearchRow}>
                <TextInput
                  ref={offerSearchInputRef}
                  accessibilityLabel="Search saved offers by buyer or co-buyer, property, price, status, or saved date"
                  accessibilityHint={workspace.hasMoreOffers ? 'Filters loaded offers as you type. Search by the saved date shown on an offer, such as October 26, 2026. Press Search to include older saved offers.' : 'Filters your saved offers as you type. Search by the saved date shown on an offer, such as October 26, 2026.'}
                  autoCapitalize="none"
                  autoCorrect={false}
                  clearButtonMode="never"
                  onChangeText={(value) => {
                    olderOfferSearchRequestRef.current += 1;
                    olderOfferSearchBusyRef.current = false;
                    setOlderOfferSearch(null);
                    setOlderOfferSearchLoading(false);
                    setOlderOfferSearchError('');
                    setOfferSearch(value);
                  }}
                  placeholder="Search buyer, property, price, status, or saved date"
                  placeholderTextColor={colors.muted}
                  maxLength={160}
                  onSubmitEditing={submitOfferSearch}
                  returnKeyType="search"
                  style={styles.offerSearchInput}
                  value={offerSearch}
                />
                {(!!offerSearch || offerStatusFilter !== 'all') && <Pressable accessibilityRole="button" accessibilityLabel={offerStatusFilter !== 'all' ? 'Clear offer search and status filter' : 'Clear offer search'} accessibilityHint="Shows all offers currently loaded in your workspace." onPress={clearOfferFilters} style={styles.offerSearchClear}><Text style={styles.offerSearchClearText}>{offerStatusFilter !== 'all' ? 'Clear filters' : 'Clear'}</Text></Pressable>}
              </View>
            )}
            {olderOfferSearchLoading && !completedOlderSearch && <View accessibilityLiveRegion="polite" style={styles.loadMoreOffersProgress}><ActivityIndicator color={colors.accent} /><Text style={styles.activityMeta}>Searching older offers…</Text></View>}
            {!!olderOfferSearchError && !completedOlderSearch && <Text accessibilityLiveRegion="polite" style={styles.moreOffersError}>{olderOfferSearchError}</Text>}
            {visibleOffers.length === 0 && completedOlderSearch?.hasMoreMatches && <LoadMoreOfferSearchMatchesControl loading={olderOfferSearchLoading} error={olderOfferSearchError} onPress={loadMoreOlderOfferMatches} />}
            {workspace.offers.length > 0 && (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.offerStatusFilters}>
                {OFFER_STATUS_FILTERS.map((filter) => {
                  const selected = offerStatusFilter === filter.value;
                  return (
                    <Pressable key={filter.value} accessibilityRole="button" accessibilityLabel={`Filter offers: ${filter.label}`} accessibilityHint="Filters the offers currently loaded in this list." accessibilityState={{ selected }} onPress={() => selectOfferStatusFilter(filter.value)} style={[styles.offerStatusFilter, selected && styles.offerStatusFilterSelected]}>
                      <Text style={[styles.offerStatusFilterText, selected && styles.offerStatusFilterTextSelected]}>{filter.label}</Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            )}
            <View style={styles.offerQuickActions}>
              <Pressable accessibilityRole="button" accessibilityLabel="Review prepared documents in the app" accessibilityHint="Shows your saved forms and agreement PDFs inside the app." onPress={openPreparedDocuments} style={styles.startOfferSecondaryButton}>
                <Text style={styles.startOfferSecondaryText}>Review prepared documents</Text>
              </Pressable>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Find a provider in the app" accessibilityHint="Browse the public partner directory inside HomeOfferFlow." onPress={()=>setPartnerDirectoryOpen(true)} style={styles.startOfferSecondaryButton}><Text style={styles.startOfferSecondaryText}>Find a provider</Text></Pressable>
            <Text style={styles.startOfferHint}>Other agent tools: prepared documents and providers.</Text>
          </View>}
          ListEmptyComponent={workspace.offers.length ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyTitle}>{describeOfferSearchEmptyTitle(completedOlderSearch)}</Text>
              <Text accessibilityLiveRegion="polite" style={styles.emptyText}>{completedOlderSearch
                ? completedOlderSearch.hasMoreMatches ? offerStatusFilter === 'all'
                  ? 'More than 100 saved offers match. Load more matches to continue.'
                  : `No matches among the first 100 results for ${OFFER_STATUS_FILTERS.find(filter => filter.value === offerStatusFilter)?.label || 'this status'}. Load more matches or refine your search.`
                  : 'No matches across your saved offers.'
                : offerSearch.trim()
                ? workspace.hasMoreOffers ? 'Try another property or status, clear filters, or load older offers.' : 'Try another property or status, or clear filters.'
                : workspace.hasMoreOffers ? 'Try another status, clear filters, or load older offers.' : 'Try another status or clear filters.'}</Text>
              {(offerSearch.trim() || offerStatusFilter !== 'all') && <Pressable accessibilityRole="button" accessibilityLabel="Clear offer search and status filter" accessibilityHint="Shows all offers currently loaded in your workspace." onPress={clearOfferFilters} style={styles.emptyFilterReset}><Text style={styles.startOfferSecondaryText}>Clear filters</Text></Pressable>}
              {!completedOlderSearch && (workspace.hasMoreOffers || moreOffersError) && <LoadMoreOffersControl loading={loadingMoreOffers} error={moreOffersError} onPress={onLoadMoreOffers} />}
            </View>
          ) : (
            <View style={styles.emptyCard}><Text accessibilityLiveRegion="polite" style={styles.emptyTitle}>{emptyOffersCopy.title}</Text><Text style={styles.emptyText}>{emptyOffersCopy.message}</Text></View>
          )}
          ListFooterComponent={visibleOffers.length > 0 && !loading
            ? completedOlderSearch?.hasMoreMatches
              ? <LoadMoreOfferSearchMatchesControl loading={olderOfferSearchLoading} error={olderOfferSearchError} onPress={loadMoreOlderOfferMatches} />
              : !completedOlderSearch && (workspace.hasMoreOffers || moreOffersError || loadingMoreOffers)
                ? <LoadMoreOffersControl loading={loadingMoreOffers} error={moreOffersError} onPress={onLoadMoreOffers} />
                : null
            : null}
        />
      )}
      {tab === 'offers' && <View accessibilityLabel="Document actions" style={styles.packetActionDock}>
        <Pressable accessibilityRole="button" accessibilityLabel={openingDocumentWorkflow === 'representation' ? 'Opening representation choices' : 'Prepare a buyer or tenant representation agreement'} accessibilityHint="Choose a short or long buyer or tenant agreement, then prepare and review the packet inside the app." accessibilityState={{ disabled: Boolean(openingDocumentWorkflow), busy: openingDocumentWorkflow === 'representation' }} disabled={Boolean(openingDocumentWorkflow)} onPress={openRepresentation} style={[styles.packetActionButton, openingDocumentWorkflow && styles.disabled]}>
          <Text accessibilityLiveRegion="polite" style={styles.packetActionText}>{openingDocumentWorkflow === 'representation' ? 'Opening…' : 'Representation'}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={openingDocumentWorkflow === 'forms' ? 'Opening Guided Forms' : 'Open Guided Forms'} accessibilityHint="Create or reopen document packages, prepare forms and check signing inside the app." accessibilityState={{ disabled: Boolean(openingDocumentWorkflow), busy: openingDocumentWorkflow === 'forms' }} disabled={Boolean(openingDocumentWorkflow)} onPress={openGuidedForms} style={[styles.packetActionButton, openingDocumentWorkflow && styles.disabled]}>
          <Text accessibilityLiveRegion="polite" style={styles.packetActionText}>{openingDocumentWorkflow === 'forms' ? 'Opening…' : 'Guided Forms'}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={openingDocumentWorkflow === 'listing' ? 'Opening listing tools' : 'Open seller or landlord listing tools'} accessibilityHint="Choose a sale or lease listing, then prepare and review its packet inside the app." accessibilityState={{ disabled: Boolean(openingDocumentWorkflow), busy: openingDocumentWorkflow === 'listing' }} disabled={Boolean(openingDocumentWorkflow)} onPress={openListingTools} style={[styles.packetActionButton, openingDocumentWorkflow && styles.disabled]}>
          <Text accessibilityLiveRegion="polite" style={styles.packetActionText}>{openingDocumentWorkflow === 'listing' ? 'Opening…' : 'Listing Tools'}</Text>
        </Pressable>
        {amendmentAvailable && <Pressable accessibilityRole="button" accessibilityLabel={openingDocumentWorkflow === 'amendment' ? 'Opening contract amendment' : 'Amend a contract'} accessibilityHint="Reopen a pending amendment request or prepare and sign a contract amendment inside the app." accessibilityState={{disabled:Boolean(openingDocumentWorkflow),busy:openingDocumentWorkflow==='amendment'}} disabled={Boolean(openingDocumentWorkflow)} onPress={openAmendment} style={[styles.packetActionButton,openingDocumentWorkflow&&styles.disabled]}>
          <Text accessibilityLiveRegion="polite" style={styles.packetActionText}>{openingDocumentWorkflow==='amendment'?'Opening…':'Amendments'}</Text>
        </Pressable>}
        <Pressable accessibilityRole="button" accessibilityLabel={openingDocumentWorkflow === 'disclosures' ? 'Opening seller disclosures' : 'Open seller disclosures'} accessibilityHint="Create or reopen saved seller disclosure answers inside the app. Seller review and signatures are separate." accessibilityState={{ disabled: Boolean(openingDocumentWorkflow), busy: openingDocumentWorkflow === 'disclosures' }} disabled={Boolean(openingDocumentWorkflow)} onPress={openDisclosures} style={[styles.packetActionButton, openingDocumentWorkflow && styles.disabled]}>
          <Text accessibilityLiveRegion="polite" style={styles.packetActionText}>{openingDocumentWorkflow === 'disclosures' ? 'Opening…' : 'Seller Disclosures'}</Text>
        </Pressable>
      </View>}
      {draftEditorOpen && <OfferDraftEditor key={draftEditorOffer?.id || 'new-offer-draft'} session={session} offer={draftEditorOffer} onCancel={() => { setDraftEditorOpen(false); setDraftEditorSnapshotInvalidated(false); }} onRefresh={onRefresh} onSaved={() => onRefresh()} onContinue={(saved) => { setDraftEditorOpen(false); void onContinueOffer(saved); }} savedOfferMutationsAllowed={draftEditorMutationsAllowed} />}
    </SafeAreaView>
  );
}

class AppErrorBoundary extends React.Component {
  state = { hasError: false, webOpenError: false, webOpening: false };
  webFallbackLock = { current: false };
  errorHeadingRef = React.createRef();

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch() {
    requestAnimationFrame(() => {
      const heading = this.errorHeadingRef.current;
      if (heading) AccessibilityInfo.sendAccessibilityEvent(heading, 'focus');
    });
  }

  retry = () => this.setState({ hasError: false, webOpenError: false });

  openWebFallback = () => runSingleFlightAction(this.webFallbackLock, async () => {
    this.setState({ webOpening: true, webOpenError: false });
    try {
      const opened = await openHomeOfferFlowWebFallback(url => Linking.openURL(url));
      if (!opened) this.setState({ webOpenError: true });
    } finally {
      this.setState({ webOpening: false });
    }
  });

  render() {
    if (this.state.hasError) {
      return (
        <SafeAreaView style={styles.appErrorScreen}>
          <View style={styles.appErrorContent}>
            <Text ref={this.errorHeadingRef} accessible accessibilityRole="header" style={styles.stateTitle}>HomeOfferFlow couldn’t open</Text>
            <Text style={styles.stateText}>Try again, or continue in HomeOfferFlow in your browser. Sign in there if asked. Changes that were not saved may need to be entered again.</Text>
            <Pressable accessibilityRole="button" accessibilityState={{ disabled: this.state.webOpening }} disabled={this.state.webOpening} onPress={this.retry} style={[styles.appErrorButton, this.state.webOpening && styles.disabled]}>
              <Text style={styles.primaryButtonText}>Try again</Text>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel={this.state.webOpening ? 'Opening HomeOfferFlow in browser' : 'Open HomeOfferFlow in browser'} accessibilityState={{ disabled: this.state.webOpening, busy: this.state.webOpening }} disabled={this.state.webOpening} onPress={this.openWebFallback} style={[styles.appErrorWebButton, this.state.webOpening && styles.disabled]}>
              <Text accessibilityLiveRegion="polite" style={styles.appErrorWebButtonText}>{this.state.webOpening ? 'Opening browser…' : 'Open HomeOfferFlow in browser'}</Text>
            </Pressable>
            {this.state.webOpenError && <Text accessibilityLiveRegion="polite" style={styles.appErrorOpenMessage}>The browser could not be opened. Close and reopen HomeOfferFlow to try again.</Text>}
          </View>
        </SafeAreaView>
      );
    }

    return this.props.children;
  }
}

function HomeOfferFlowApp() {
  const [session, setSession] = useState(null);
  const [demoMode, setDemoMode] = useState(false);
  const [policyPage,setPolicyPage]=useState(null);
  const [privacyCoverVisible, setPrivacyCoverVisible] = useState(AppState.currentState !== 'active');
  const [captureProtectionAccountId, setCaptureProtectionAccountId] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [registrationOpen,setRegistrationOpen]=useState(false);
  const authEntry=useMemo(()=>createNativeAuthEntry({client:supabase,redirectTo:createAuthRedirectUrl()}),[]);
  useEffect(()=>{if(session?.user?.id)setRegistrationOpen(false);},[session?.user?.id]);
  const [authMessage, setAuthMessage] = useState({ text: '' });
  const [sessionActionBusy, setSessionActionBusy] = useState(false);
  const [sessionActionKind, setSessionActionKind] = useState('');
  const sessionActionLockRef = useRef(false);
  const [nativeFlow,setNativeFlow]=useState(null);
  const supportCloseRequestRef=useRef(null);
  const timelineCloseRequestRef=useRef(null);
  const nativeFlowRef=useRef(null),nativeFlowOpenLockRef=useRef(false),nativeOfferCacheCleanupRef=useRef(Promise.resolve(true));
  const completedOfferPdfCacheCleanupRef = useRef(Promise.resolve(true));
  const preparedDocumentPdfCacheCleanupRef = useRef(Promise.resolve(true));
  const iabsPdfCacheCleanupRef = useRef(Promise.resolve(true));
  const iabsPickerCacheCleanupRef = useRef(Promise.resolve(true));
  const [workspace, setWorkspace] = useState({ account: {}, profile: {}, offers: [] });
  const [workspaceLoadedAt, setWorkspaceLoadedAt] = useState(null);
  const [hasLoadedWorkspace, setHasLoadedWorkspace] = useState(false);
  const [workspaceLoading, setWorkspaceLoading] = useState(false);
  const [workspaceError, setWorkspaceError] = useState('');
  const [loadingMoreOffers, setLoadingMoreOffers] = useState(false);
  const [moreOffersError, setMoreOffersError] = useState('');
  const [refreshVersion, setRefreshVersion] = useState(0);
  const processedLinks = useMemo(() => new Set(), []);
  const [amendmentAvailability,setAmendmentAvailability]=useState({account:null,available:false});
  const requestGateRef = useRef(null);
  const workspaceRequestCoalescerRef = useRef(null);
  const workspaceGenerationRef = useRef(0);
  const nextOfferOffsetRef = useRef(0);
  const offerPageBusyRef = useRef(false);
  const workspaceReturnRefreshRef = useRef(null);
  if (!requestGateRef.current) requestGateRef.current = createAccountRequestGate();
  if (!workspaceRequestCoalescerRef.current) workspaceRequestCoalescerRef.current = createRequestCoalescer();
  if (!workspaceReturnRefreshRef.current) workspaceReturnRefreshRef.current = createWorkspaceReturnRefreshGate();

  useEffect(()=>{
    const userId=session?.user?.id,account=requestGateRef.current.captureAccount(userId),controller=new AbortController();let active=true;
    setAmendmentAvailability({account,available:false});
    const isCurrent=()=>active&&requestGateRef.current.isAccountCurrent(account);
    if(userId&&isCurrent())loadAmendmentEntryAvailability({userId,isCurrent,runtime:nativeAmendmentRuntime,loadAvailability:()=>loadNativeAmendmentAvailability(supabase,userId,{isCurrent,timeoutMs:15000,signal:controller.signal})}).then(value=>{if(isCurrent())setAmendmentAvailability({account,available:value.available===true});}).catch(()=>{});
    return()=>{active=false;controller.abort();};
  },[session?.user?.id,refreshVersion]);

  const closeNativeOffer=useCallback((expectedFlow)=>{
    if(expectedFlow!==undefined&&(!expectedFlow||nativeFlowRef.current!==expectedFlow))return false;
    const supportOnly=nativeFlowRef.current?.kind==='support';
    nativeFlowRef.current?.flow.dispose();nativeFlowRef.current=null;setNativeFlow(null);
    nativeOfferCacheCleanupRef.current=nativeOfferCacheCleanupRef.current.catch(()=>false).then(()=>clearNativeDocumentCaches()).catch(()=>false);
    if(!supportOnly)setRefreshVersion(value=>value+1);
    return true;
  },[]);
  useEffect(()=>{
    iabsPickerCacheCleanupRef.current=clearCompletedOfferPdfCache(()=>new Directory(Paths.cache,'DocumentPicker'));
    nativeOfferCacheCleanupRef.current=clearNativeDocumentCaches().catch(()=>false);
    return()=>{nativeFlowRef.current?.flow.dispose();nativeFlowRef.current=null;clearNativeDocumentCaches().catch(()=>false);};
  },[]);

  useEffect(() => {
    let active = true;
    const cancelAuthStartupFallback = scheduleAuthStartupFallback(() => {
      if (!active) return;
      setAuthMessage({ text: 'Secure sign-in is taking longer than expected. You can sign in again or keep the app open while it finishes.', error: true });
      setAuthReady(true);
    });
    const authSessionRestoreGate = createAuthSessionRestoreGate();
    const authSubscription = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (active) {
        authSessionRestoreGate.observe(event);
        const changed = requestGateRef.current.setUser(nextSession?.user?.id);
        if (changed) {
          closeNativeOffer();
          iabsPickerCacheCleanupRef.current = iabsPickerCacheCleanupRef.current.catch(() => false)
            .then(() => clearCompletedOfferPdfCache(() => new Directory(Paths.cache, 'DocumentPicker')));
          iabsPdfCacheCleanupRef.current = iabsPdfCacheCleanupRef.current.catch(() => false)
            .then(() => clearCompletedOfferPdfCache(() => new File(Paths.cache, 'homeofferflow-iabs.pdf')));
          preparedDocumentPdfCacheCleanupRef.current = preparedDocumentPdfCacheCleanupRef.current.catch(() => false)
            .then(() => clearCompletedOfferPdfCache(() => new File(Paths.cache, 'homeofferflow-prepared-document.pdf')));
          completedOfferPdfCacheCleanupRef.current = completedOfferPdfCacheCleanupRef.current
            .catch(() => false)
            .then(() => clearCompletedOfferPdfCache(() => new File(Paths.cache, 'homeofferflow-completed-offer.pdf')));
          workspaceRequestCoalescerRef.current.clear();
          workspaceGenerationRef.current += 1;
          nextOfferOffsetRef.current = 0;
          offerPageBusyRef.current = false;
          setWorkspace({ account: {}, profile: {}, offers: [] });
          setWorkspaceLoadedAt(null);
          setHasLoadedWorkspace(false);
          setWorkspaceError('');
          setWorkspaceLoading(false);
          setLoadingMoreOffers(false);
          setMoreOffersError('');
        }
        setSession(nextSession);
        if (nextSession) {
          cancelAuthStartupFallback();
          setAuthReady(true);
        }
        if (!nextSession) {
          setWorkspace({ account: {}, profile: {}, offers: [] });
          setWorkspaceLoadedAt(null);
          setHasLoadedWorkspace(false);
        }
      }
    }).data.subscription;

    const handleUrl = async (url) => {
      if (!url || processedLinks.has(url)) return;
      processedLinks.add(url);
      if (processedLinks.size > 8) processedLinks.delete(processedLinks.values().next().value);
      const result = await completeAgentMagicLink(supabase, url);
      if (!result.ignored && !result.ok && active) setAuthMessage({ text: result.message, error: true });
    };
    const linkSubscription = Linking.addEventListener('url', ({ url }) => { void handleUrl(url); });

    void (async () => {
      let initialUrl = null;
      try {
        initialUrl = await Linking.getInitialURL();
      } catch {
        if (active) setAuthMessage({ text: 'We couldn’t check for a sign-in link. You can request a new one.', error: true });
      }
      if (initialUrl) {
        try {
          await handleUrl(initialUrl);
        } catch {
          if (active) setAuthMessage({ text: 'We couldn’t complete that sign-in link. You can request a new one.', error: true });
        }
      }
    })();

    void (async () => {
      const sessionRestoreSnapshot = authSessionRestoreGate.snapshot();
      try {
        const { data, error } = await supabase.auth.getSession();
        if (error) throw error;
        if (active && authSessionRestoreGate.isCurrent(sessionRestoreSnapshot)) {
          if (requestGateRef.current.setUser(data.session?.user?.id)) workspaceRequestCoalescerRef.current.clear();
          setSession(data.session);
        }
      } catch {
        if (active && authSessionRestoreGate.isCurrent(sessionRestoreSnapshot)) {
          setAuthMessage({ text: 'We couldn’t restore your secure session. Sign in again.', error: true });
        }
      } finally {
        cancelAuthStartupFallback();
        if (active) setAuthReady(true);
      }
    })();

    return () => {
      active = false;
      cancelAuthStartupFallback();
      authSubscription.unsubscribe();
      linkSubscription.remove();
    };
  }, [processedLinks]);

  const loadWorkspace = useCallback(({ includeOffers = true } = {}) => {
    const userId = session?.user?.id;
    if (!userId) return Promise.resolve();
    const scope = includeOffers ? 'workspace' : 'profile';
    if (!includeOffers) {
      const workspaceRequest = workspaceRequestCoalescerRef.current.get(JSON.stringify([userId, 'workspace']));
      if (workspaceRequest) return workspaceRequest;
    }
    return workspaceRequestCoalescerRef.current.run(JSON.stringify([userId, scope]), async () => {
      if (includeOffers) {
        workspaceGenerationRef.current += 1;
        nextOfferOffsetRef.current = 0;
        offerPageBusyRef.current = false;
        setLoadingMoreOffers(false);
        setMoreOffersError('');
      }
      const request = requestGateRef.current.begin(userId);
      setWorkspaceLoading(true);
      setWorkspaceError('');
      try {
        const result = await loadAgentWorkspace(supabase, userId, { includeOffers });
        if (!requestGateRef.current.isCurrent(request)) return;
        if (Array.isArray(result.offers)) nextOfferOffsetRef.current = result.offers.length;
        setWorkspace((current) => retainWorkspaceSnapshotsOnPartialFailure(current, result, userId));
        setHasLoadedWorkspace(true);
        if (includeOffers) setWorkspaceLoadedAt(Date.now());
      } catch (error) {
        if (!requestGateRef.current.isCurrent(request)) return;
        setWorkspaceError(error.message || 'We couldn’t load your agent workspace. Refresh to try again.');
      } finally {
        if (requestGateRef.current.isCurrent(request)) setWorkspaceLoading(false);
      }
    });
  }, [session?.user?.id]);

  const loadProfile = useCallback(() => loadWorkspace({ includeOffers: !hasLoadedWorkspace }), [loadWorkspace, hasLoadedWorkspace]);

  useEffect(() => {
    if (!session?.user?.id) return undefined;
    let disposed = false;
    void enableWorkspaceCaptureProtection(Platform.OS, ScreenCapture).then(() => {
      if (!disposed) {
        setCaptureProtectionAccountId(session.user.id);
        setPrivacyCoverVisible(AppState.currentState !== 'active');
      }
    }).catch(() => {
      if (!disposed) {
        setCaptureProtectionAccountId(session.user.id);
        setPrivacyCoverVisible(AppState.currentState !== 'active');
      }
    });
    return () => {
      disposed = true;
      setCaptureProtectionAccountId(null);
      void disableWorkspaceCaptureProtection(Platform.OS, ScreenCapture).catch(() => {});
    };
  }, [session?.user?.id]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      setPrivacyCoverVisible(state !== 'active');
      if (workspaceReturnRefreshRef.current.onAppStateChange(state)) void loadWorkspace();
    });
    return () => subscription.remove();
  }, [loadWorkspace]);

  const loadMoreOffers = useCallback(async () => {
    const userId = session?.user?.id;
    if (!userId || workspaceLoading || !workspace.hasMoreOffers || offerPageBusyRef.current || !requestGateRef.current.isUserCurrent(userId)) return;
    const generation = workspaceGenerationRef.current;
    const offset = nextOfferOffsetRef.current;
    offerPageBusyRef.current = true;
    setLoadingMoreOffers(true);
    setMoreOffersError('');
    try {
      const page = await loadMoreAgentOffers(supabase, userId, offset);
      if (generation !== workspaceGenerationRef.current || !requestGateRef.current.isUserCurrent(userId)) return;
      nextOfferOffsetRef.current = offset + page.offers.length;
      setWorkspace((current) => appendOfferPageForAccount(current, page, userId));
    } catch {
      if (generation === workspaceGenerationRef.current && requestGateRef.current.isUserCurrent(userId)) {
        setMoreOffersError('We couldn’t load older offers. Check your connection and try again.');
      }
    } finally {
      if (generation === workspaceGenerationRef.current) {
        offerPageBusyRef.current = false;
        setLoadingMoreOffers(false);
      }
    }
  }, [session?.user?.id, workspace.offers.length, workspace.hasMoreOffers, workspaceLoading]);

  const searchOlderOffers = useCallback(async (query, offset = 0) => {
    const userId = session?.user?.id;
    const account = requestGateRef.current.captureAccount(userId);
    if (!requestGateRef.current.isAccountCurrent(account)) {
      throw new Error('Sign in again before searching saved offers.');
    }
    const result = await searchAgentOffers(supabase, userId, query, { offset });
    if (!requestGateRef.current.isAccountCurrent(account)) {
      throw new Error('Your account changed before the offer search finished.');
    }
    return result;
  }, [session?.user?.id]);

  const refreshSigningStatus = useCallback(async (offer) => {
    const userId = session?.user?.id;
    const account = requestGateRef.current.captureAccount(userId);
    if (!requestGateRef.current.isAccountCurrent(account)) {
      throw new Error('Sign in again before refreshing signing status.');
    }
    const statusResult = await refreshOfferSignatureStatus({
      accessToken: session.access_token,
      offerId: offer.id,
      auth: supabase.auth,
      expectedUserId: userId
    });
    if (!requestGateRef.current.isAccountCurrent(account)) {
      throw new Error('Your account changed before the status refresh finished. Refresh your workspace.');
    }
    setWorkspace((current) => {
      if (!requestGateRef.current.isAccountCurrent(account)) return current;
      return {
        ...current,
        offers: current.offers.map((item) => String(item.id) === String(offer.id)
          ? { ...item, signwell_status: statusResult.status,
              email_delivery_bounced: item.email_delivery_bounced === true || statusResult.emailDeliveryBounced }
          : item)
      };
    });
    return statusResult;
  }, [session?.access_token, session?.user?.id]);

  const openCompletedOfferPdf = useCallback(async (offer, {action='preview'}={}) => {
    const userId = session?.user?.id;
    const account = requestGateRef.current.captureAccount(userId);
    if (!requestGateRef.current.isAccountCurrent(account)) {
      throw new Error('Sign in again before opening the completed offer PDF.');
    }
    if (!await completedOfferPdfCacheCleanupRef.current) {
      throw new Error('We couldn’t securely clear the previous offer PDF. Sign out and try again.');
    }
    await openCompletedOfferPdfPreview({
      accessToken: session.access_token,
      offerId: offer.id,
      auth: supabase.auth,
      expectedUserId: userId,
      downloadPdf: downloadCompletedOfferPdf,
      isAccountCurrent: () => requestGateRef.current.isAccountCurrent(account),
      createTemporaryFile: () => new File(Paths.cache, 'homeofferflow-completed-offer.pdf'),
      canPreviewFile: file => nativePdfOutput.available(file,action),
      previewFile: file => nativePdfOutput.open(file,{action,title:'Completed offer PDF'})
    });
  }, [session?.access_token, session?.user?.id]);

  const openUnsignedOfferPdf=useCallback(async (offer,{action='preview'}={})=>{
    const userId=session?.user?.id,account=requestGateRef.current.captureAccount(userId);
    const isCurrent=()=>requestGateRef.current.isAccountCurrent(account);
    if(!isCurrent()||!await nativeOfferCacheCleanupRef.current)throw Error('Private PDF access unavailable.');
    const bytes=await downloadUnsignedOfferPacket(supabase,userId,offer.id,{isCurrent});
    if(!isCurrent())throw Error('Account changed.');
    return nativeOfferPacketPreview.open({bytes,isCurrent,action});
  },[session?.user?.id]);

  const loadActivity = useCallback(async (offer, offset = 0) => {
    const userId = session?.user?.id;
    const account = requestGateRef.current.captureAccount(userId);
    if (!requestGateRef.current.isAccountCurrent(account)) {
      throw new Error('Sign in again to view offer activity.');
    }
    const result = await loadOfferActivityPage(supabase, userId, offer.id, { offset });
    if (!requestGateRef.current.isAccountCurrent(account)) {
      throw new Error('Your account changed before activity finished loading. Refresh your workspace.');
    }
    return result;
  }, [session?.user?.id]);

  useEffect(() => { void loadWorkspace(); }, [loadWorkspace, refreshVersion]);

  const submitMagicLink = async (email) => {
    setAuthBusy(true);
    setAuthMessage({ text: '' });
    try {
      const result = await authEntry.signIn(email);
      setAuthMessage({ text: result.message, error: !result.ok });
      return result.cooldown === true;
    } catch {
      setAuthMessage({ text: GENERIC_SIGN_IN_RESPONSE });
      return false;
    } finally {
      setAuthBusy(false);
    }
  };

  const openOffer = useCallback(async (offer) => {
    const userId = session?.user?.id;
    const account = requestGateRef.current.captureAccount(userId);
    if (!requestGateRef.current.isAccountCurrent(account)) throw new Error('Sign in again to review this offer.');
    const detail = await loadAgentOfferDetail(supabase, userId, offer.id);
    if (!requestGateRef.current.isAccountCurrent(account)) throw new Error('Your account changed before the offer loaded. Refresh your workspace.');
    return detail;
  }, [session?.user?.id]);

  const openNativeOffer=useCallback(async(mode='new',offer=null)=>{
    if(nativeFlowOpenLockRef.current||nativeFlowRef.current)return false;
    nativeFlowOpenLockRef.current=true;
    const userId=session?.user?.id,account=requestGateRef.current.captureAccount(userId);
    const isAccountCurrent=()=>requestGateRef.current.isAccountCurrent(account);
    try{
      if(!isAccountCurrent())throw Error('Sign in again.');
      const clean=await Promise.all([nativeOfferCacheCleanupRef.current,iabsPickerCacheCleanupRef.current]);
      if(!isAccountCurrent()||clean.some(value=>value!==true))throw Error('Private document cleanup unconfirmed.');
      const flow=createNativeOfferFlow({runtime:nativeOfferRuntime,userId,mode,offerId:offer?.id||null,isCurrent:isAccountCurrent,
        profileDefaults:captureOfferProfileDefaults({workspace,userId,accountEmail:session?.user?.email,available:hasLoadedWorkspace&&!workspaceLoading&&!workspaceError}),
        loadIabs:()=>loadIabsProfile(supabase,userId,{isCurrent:isAccountCurrent}),
        loadDetail:owned=>openOffer(owned),onSaved:()=>setRefreshVersion(value=>value+1)});
      const context={flow,account};nativeFlowRef.current=context;setNativeFlow(context);return true;
    }catch{if(isAccountCurrent())Alert.alert('Couldn’t open this offer','Your saved offers are unchanged. Try again after the current PDF closes. If the problem continues, sign out and sign in again.');return false;}
    finally{nativeFlowOpenLockRef.current=false;}
  },[session?.user?.id,session?.user?.email,openOffer,workspace,hasLoadedWorkspace,workspaceLoading,workspaceError]);
  const continueOfferNatively=useCallback(offer=>openNativeOffer('edit',offer),[openNativeOffer]);
  const startOffer=useCallback(()=>openNativeOffer('new'),[openNativeOffer]);

  const openNativeRepresentation=useCallback(async(initialAgreementId=null)=>{
    if(nativeFlowOpenLockRef.current||nativeFlowRef.current)return false;
    nativeFlowOpenLockRef.current=true;
    const userId=session?.user?.id,account=requestGateRef.current.captureAccount(userId);
    const isCurrent=()=>requestGateRef.current.isAccountCurrent(account);
    try{
      if(!isCurrent())throw Error('Sign in again.');
      const clean=await Promise.all([nativeOfferCacheCleanupRef.current,iabsPickerCacheCleanupRef.current]);
      if(!isCurrent()||clean.some(value=>value!==true))throw Error('Private document cleanup unconfirmed.');
      if(initialAgreementId!==null&&!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(initialAgreementId))throw Error('Choose a saved agreement.');
      const flow=nativeRepresentation.runtime.createSession({userId,isCurrent});
      const context={kind:'representation',flow,account,initialAgreementId};
      nativeFlowRef.current=context;setNativeFlow(context);return true;
    }catch{if(isCurrent())Alert.alert('Couldn’t open agreements','Your saved agreements are unchanged. Try again after the current PDF closes.');return false;}
    finally{nativeFlowOpenLockRef.current=false;}
  },[session?.user?.id]);

  const openNativeListing=useCallback(async(initialAgreementId=null)=>{
    if(nativeFlowOpenLockRef.current||nativeFlowRef.current)return false;
    nativeFlowOpenLockRef.current=true;
    const userId=session?.user?.id,account=requestGateRef.current.captureAccount(userId);
    const isCurrent=()=>requestGateRef.current.isAccountCurrent(account);
    try{
      if(!isCurrent())throw Error('Sign in again.');
      const clean=await Promise.all([nativeOfferCacheCleanupRef.current,iabsPickerCacheCleanupRef.current]);
      if(!isCurrent()||clean.some(value=>value!==true))throw Error('Private document cleanup unconfirmed.');
      if(initialAgreementId!==null&&!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(initialAgreementId))throw Error('Choose a saved agreement.');
      const flow=nativeListingRuntime.createSession({userId,isCurrent});
      const context={kind:'listing',flow,account,initialAgreementId};
      nativeFlowRef.current=context;setNativeFlow(context);return true;
    }catch{if(isCurrent())Alert.alert('Couldn’t open listing tools','Your saved listings are unchanged. Try again after the current PDF closes.');return false;}
    finally{nativeFlowOpenLockRef.current=false;}
  },[session?.user?.id]);

  const openNativeConsumer=useCallback(async(initialAgreementId=null)=>{
    if(nativeFlowOpenLockRef.current||nativeFlowRef.current)return false;
    nativeFlowOpenLockRef.current=true;
    const userId=session?.user?.id,account=requestGateRef.current.captureAccount(userId);
    const isCurrent=()=>requestGateRef.current.isAccountCurrent(account);
    try{
      if(!isCurrent())throw Error('Sign in again.');
      const clean=await Promise.all([nativeOfferCacheCleanupRef.current,iabsPickerCacheCleanupRef.current]);
      if(!isCurrent()||clean.some(value=>value!==true))throw Error('Private document cleanup unconfirmed.');
      if(initialAgreementId!==null&&!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(initialAgreementId))throw Error('Choose a saved agreement.');
      const flow=nativeConsumerRuntime.createSession({userId,isCurrent});
      const context={kind:'consumer',flow,account,initialAgreementId};
      nativeFlowRef.current=context;setNativeFlow(context);return true;
    }catch{if(isCurrent())Alert.alert('Couldn’t open guided documents','Your saved documents are unchanged. Try again after the current PDF closes.');return false;}
    finally{nativeFlowOpenLockRef.current=false;}
  },[session?.user?.id]);

  const openNativeContractTimeline=useCallback(async(offerId,{canEnter=()=>true}={})=>{
    if(typeof canEnter!=='function'||nativeFlowOpenLockRef.current||nativeFlowRef.current)return false;
    nativeFlowOpenLockRef.current=true;
    const userId=session?.user?.id,account=requestGateRef.current.captureAccount(userId),isCurrent=()=>requestGateRef.current.isAccountCurrent(account);
    try{
      if(!isCurrent()||!canEnter())return false;
      const clean=await Promise.all([nativeOfferCacheCleanupRef.current,iabsPickerCacheCleanupRef.current]);
      if(!isCurrent()||!canEnter()||clean.some(value=>value!==true))return false;
      let flow;const flowCurrent=()=>isCurrent()&&Boolean(flow?.isCurrent());
      flow=createContractTimelineModel({isCurrent,services:{load:()=>loadContractTimeline(supabase,userId,offerId,{isCurrent:flowCurrent}),save:(base,entries)=>saveContractTimeline(supabase,userId,base,entries,{confirmed:true,isCurrent:flowCurrent}),shareCalendar:options=>nativeContractCalendar.share(options)}});
      const context={kind:'timeline',flow,account};nativeFlowRef.current=context;setNativeFlow(context);return true;
    }finally{nativeFlowOpenLockRef.current=false;}
  },[session?.user?.id]);

  const openNativeAmendment=useCallback(async(initialAgreementId=null)=>{
    if(nativeFlowOpenLockRef.current||nativeFlowRef.current)return false;
    nativeFlowOpenLockRef.current=true;
    const userId=session?.user?.id,account=requestGateRef.current.captureAccount(userId);
    const isCurrent=()=>requestGateRef.current.isAccountCurrent(account);
    try{
      if(!isCurrent())throw Error('Sign in again.');
      const clean=await Promise.all([nativeOfferCacheCleanupRef.current,iabsPickerCacheCleanupRef.current]);
      if(!isCurrent()||clean.some(value=>value!==true))throw Error('Private document cleanup unconfirmed.');
      const entry=await createAmendmentEntry({userId,isCurrent,initialAgreementId,runtime:nativeAmendmentRuntime,
        loadAvailability:({userId,isCurrent})=>loadNativeAmendmentAvailability(supabase,userId,{isCurrent,timeoutMs:15000})});
      if(!isCurrent()){entry.flow.dispose();return false;}
      const context={kind:'amendment',flow:entry.flow,account,initialAgreementId:entry.initialAgreementId};nativeFlowRef.current=context;setNativeFlow(context);return true;
    }catch(error){if(isCurrent())Alert.alert('Couldn’t open contract amendment',error?.code==='amendment_server_version'?error.message:'Your saved amendments are unchanged. Try again after the current PDF closes.');return false;}
    finally{nativeFlowOpenLockRef.current=false;}
  },[session?.user?.id]);

  const openNativeDisclosures=useCallback(async()=>{
    if(nativeFlowOpenLockRef.current||nativeFlowRef.current)return false;
    nativeFlowOpenLockRef.current=true;
    const userId=session?.user?.id,account=requestGateRef.current.captureAccount(userId);
    const isCurrent=()=>requestGateRef.current.isAccountCurrent(account);
    try{
      if(!isCurrent())throw Error('Sign in again.');
      const clean=await Promise.all([nativeOfferCacheCleanupRef.current,iabsPickerCacheCleanupRef.current]);
      if(!isCurrent()||clean.some(value=>value!==true))throw Error('Private document cleanup unconfirmed.');
      const flow=createDisclosureWorkspace({runtime:nativeDisclosureRuntime,userId,isCurrent,isVisible:()=>AppState.currentState==='active'});
      const context={kind:'disclosures',flow,account};nativeFlowRef.current=context;setNativeFlow(context);return true;
    }catch{if(isCurrent())Alert.alert('Couldn’t open seller disclosures','Your saved disclosures are unchanged. Try again after the current PDF closes.');return false;}
    finally{nativeFlowOpenLockRef.current=false;}
  },[session?.user?.id]);

  const openGuidedForms = useCallback(async () => {
    if(nativeFlowOpenLockRef.current||nativeFlowRef.current)return false;
    nativeFlowOpenLockRef.current=true;
    const userId=session?.user?.id,account=requestGateRef.current.captureAccount(userId);
    const isCurrent=()=>requestGateRef.current.isAccountCurrent(account);
    try{
      if(!isCurrent())throw Error('Sign in again.');
      const clean=await Promise.all([nativeOfferCacheCleanupRef.current,iabsPickerCacheCleanupRef.current]);
      if(!isCurrent()||clean.some(value=>value!==true))throw Error('Private document cleanup unconfirmed.');
      const flow=nativePackages.createFlow({userId,isCurrent,isVisible:()=>AppState.currentState==='active',formRuntime:nativePackageForms});
      const context={kind:'packages',flow,account};
      nativeFlowRef.current=context;setNativeFlow(context);return true;
    }catch{if(isCurrent())Alert.alert('Couldn’t open document packages','Your saved packages are unchanged. Try again after the current PDF closes.');return false;}
    finally{nativeFlowOpenLockRef.current=false;}
  }, [session?.user?.id]);

  const openRepresentation = useCallback(() => openNativeRepresentation(), [openNativeRepresentation]);
  const reviewPreparedAgreement=useCallback(document=>{
    if(document?.formCode==='TREC-39-11')return openNativeAmendment(document.id);
    if(STANDALONE_FORM_CODES.includes(document?.formCode))return openNativeConsumer(document.id);
    if(['TXR-1101','TXR-1102'].includes(document?.formCode))return openNativeListing(document.id);
    if(!['TXR-1507','TXR-1501'].includes(document?.formCode))return Promise.resolve(false);
    return openNativeRepresentation(document.id);
  },[openNativeRepresentation,openNativeListing,openNativeConsumer,openNativeAmendment]);

  const openListingTools = useCallback(() => openNativeListing(), [openNativeListing]);

  const loadPreparedDocuments = useCallback(async (offset = 0, {search}={}) => {
    const userId = session?.user?.id;
    const account = requestGateRef.current.captureAccount(userId);
    if (!requestGateRef.current.isAccountCurrent(account)) throw new Error('Sign in again to view saved documents.');
    const page = await loadPreparedDocumentPage(supabase, userId, offset, {search});
    if (!requestGateRef.current.isAccountCurrent(account)) throw new Error('Your account changed before documents loaded. Return to your workspace.');
    return page;
  }, [session?.user?.id]);

  const openPreparedDocumentPdf = useCallback(async (document, {action='preview', isScreenCurrent=()=>true}={}) => {
    if (!['preview','print','share'].includes(action) || typeof isScreenCurrent !== 'function') throw new Error('Choose Open, Print or Share for this PDF.');
    const userId = session?.user?.id;
    const account = requestGateRef.current.captureAccount(userId);
    const isCurrent=()=>requestGateRef.current.isAccountCurrent(account) && isScreenCurrent();
    if (!isCurrent()) throw new Error('Sign in again to open this document.');
    if (!await preparedDocumentPdfCacheCleanupRef.current) throw new Error('The previous document could not be cleared securely. Sign out and try again.');
    let output;
    await openCompletedOfferPdfPreview({
      documentLabel: 'prepared document PDF', accessToken: session.access_token, offerId: document.id,
      auth: supabase.auth, expectedUserId: userId,
      downloadPdf: () => downloadPreparedDocumentPdf(supabase, userId, document),
      isAccountCurrent: isCurrent,
      createTemporaryFile: () => new File(Paths.cache, 'homeofferflow-prepared-document.pdf'),
      canPreviewFile: async file => {
        const available=await nativePdfOutput.available(file,action);
        if (!available && action !== 'preview') throw new Error(action === 'print' ? 'Printing is unavailable on this device.' : 'Sharing is unavailable on this device.');
        return available;
      },
      previewFile: async file => { output=await nativePdfOutput.open(file,{action,title:document.pdfKind === 'completed' ? 'Signed document PDF' : 'Draft document PDF'}); }
    });
    return output;
  }, [session?.access_token, session?.user?.id]);

  const reuseOfferTerms=useCallback(offer=>openNativeOffer('terms',offer),[openNativeOffer]);

  const duplicateOffer = useCallback(async (offer) => {
    const userId = session?.user?.id;
    const account = requestGateRef.current.captureAccount(userId);
    let copied = null;
    await runConfirmedOfferDuplication({
      showConfirmation: ({ onCancel, onConfirm, onDismiss }) => Alert.alert(
        'Duplicate this offer?',
        'This creates a new draft with the current buyer, property, and price. Uploaded documents and signing status will not be copied.',
        [{ text: 'Cancel', style: 'cancel', onPress: onCancel }, { text: 'Duplicate offer', onPress: onConfirm }],
        { cancelable: true, onDismiss }
      ),
      createCopy: async () => {
        copied = await nativeOfferDuplicator.duplicate({ userId, offerId: offer.id,
          isCurrent: () => requestGateRef.current.isAccountCurrent(account) });
        if (!requestGateRef.current.isAccountCurrent(account)) { copied = null; throw new Error('Your account changed. Return to your offers and refresh.'); }
        setRefreshVersion(value => value + 1);
      },
      onFailure: error => Alert.alert('Copy not confirmed', error.message || 'Return to your offers and refresh before trying again.')
    });
    return copied;
  }, [session?.user?.id]);

  const acknowledgeCopiedOfferVisible=useCallback(copy=>{
    const userId=session?.user?.id,account=requestGateRef.current.captureAccount(userId);
    return nativeOfferDuplicator.acknowledgeVisible({userId,offerId:copy?.copiedFromOfferId,copyId:copy?.id,
      isCurrent:()=>AppState.currentState==='active'&&requestGateRef.current.isAccountCurrent(account)});
  },[session?.user?.id]);

  const signOut = async () => {
    if (sessionActionLockRef.current) {
      Alert.alert('Sign-out still pending', SESSION_ACTION_UNCONFIRMED_MESSAGE);
      return;
    }
    setSessionActionKind('local');
    try {
      await runSessionAction(sessionActionLockRef, setSessionActionBusy, async () => {
        const { error } = await signOutThisDevice(supabase.auth);
        if (error) throw error;
        setAuthMessage({ text: '' });
      });
    } catch (error) {
      Alert.alert('Couldn’t sign out', error?.code === 'session_action_unconfirmed'
        ? SESSION_ACTION_UNCONFIRMED_MESSAGE : 'Check your connection and try again.');
    } finally {
      setSessionActionKind('');
    }
  };

  const revokeSessions = () => Alert.alert(
    'Sign out on all devices?',
    'This signs you out here and revokes refresh sessions across your account. Devices with an access token already issued may stay active until that token expires.',
    [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign out everywhere', style: 'destructive', onPress: async () => {
          if (sessionActionLockRef.current) {
            Alert.alert('Sign-out still pending', SESSION_ACTION_UNCONFIRMED_MESSAGE);
            return;
          }
          setSessionActionKind('global');
          try {
            await runSessionAction(sessionActionLockRef, setSessionActionBusy, async () => {
              const { error } = await signOutEverywhere(supabase.auth);
              if (error) throw error;
            });
          } catch (error) {
            Alert.alert('Couldn’t revoke all sessions', error?.code === 'session_action_unconfirmed'
              ? SESSION_ACTION_UNCONFIRMED_MESSAGE : 'Check your connection and try again. This device may already be signed out.');
          } finally {
            setSessionActionKind('');
          }
        }
      }
    ]
  );

  const iabsOptions = useCallback((scope) => ({
    storageBaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL,
    publicKey: process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    isCurrent: () => requestGateRef.current.isAccountCurrent(scope)
  }), []);
  const loadMyIabs = useCallback(async () => {
    const scope = requestGateRef.current.captureAccount(session?.user?.id);
    return loadIabsProfile(supabase, session?.user?.id, iabsOptions(scope));
  }, [session?.user?.id, iabsOptions]);
  const chooseMyIabs = useCallback(async () => {
    const scope = requestGateRef.current.captureAccount(session?.user?.id);
    if (!await iabsPickerCacheCleanupRef.current) throw new Error('The previous selected PDF could not be cleared securely. Sign out and try again.');
    if (!requestGateRef.current.isAccountCurrent(scope)) throw new Error('Your account changed. Return to your profile.');
    const result = await DocumentPicker.getDocumentAsync({ type:'application/pdf', multiple:false, copyToCacheDirectory:true });
    if (result.canceled) return null;
    const asset = result.assets?.[0]; let file;
    try {
      if (!asset?.uri?.startsWith(new Directory(Paths.cache, 'DocumentPicker').uri)) throw new Error('Choose a PDF from the document picker.');
      file = new File(asset.uri);
      if (!requestGateRef.current.isAccountCurrent(scope)) throw new Error('Your account changed. Return to your profile.');
      if (!file.exists || file.size < 1 || file.size > IABS_MAX_BYTES) throw new Error('Choose a readable PDF up to 10 MB.');
      const bytes = await file.bytes();
      if (!requestGateRef.current.isAccountCurrent(scope)) throw new Error('Your account changed. Return to your profile.');
      return validateIabsSelection(asset.name, bytes);
    } finally { if (file?.exists) await file.delete(); }
  }, [session?.user?.id]);
  const uploadMyIabs = useCallback(async (selection, expected) => {
    const scope = requestGateRef.current.captureAccount(session?.user?.id);
    if (!await iabsPdfCacheCleanupRef.current) throw new Error('The previous PDF could not be cleared securely. Sign out and try again.');
    iabsPdfCacheCleanupRef.current = clearCompletedOfferPdfCache(() => new File(Paths.cache, 'homeofferflow-iabs.pdf'));
    if (!await iabsPdfCacheCleanupRef.current) throw new Error('The previous PDF could not be cleared securely. Sign out and try again.');
    return uploadIabsProfile(supabase, session?.user?.id, selection, expected, iabsOptions(scope));
  }, [session?.user?.id, iabsOptions]);
  const removeMyIabs = useCallback(async (expected) => {
    const scope = requestGateRef.current.captureAccount(session?.user?.id);
    if (!await iabsPdfCacheCleanupRef.current) throw new Error('The previous PDF could not be cleared securely. Sign out and try again.');
    iabsPdfCacheCleanupRef.current = clearCompletedOfferPdfCache(() => new File(Paths.cache, 'homeofferflow-iabs.pdf'));
    if (!await iabsPdfCacheCleanupRef.current) throw new Error('The previous PDF could not be cleared securely. Sign out and try again.');
    return removeIabsProfile(supabase, session?.user?.id, expected, iabsOptions(scope));
  }, [session?.user?.id, iabsOptions]);
  const openMyIabsPdf = useCallback(async (document) => {
    const scope = requestGateRef.current.captureAccount(session?.user?.id);
    if (!await iabsPdfCacheCleanupRef.current) throw new Error('The previous PDF could not be cleared securely. Sign out and try again.');
    return openCompletedOfferPdfPreview({
      documentLabel:'prepared document PDF', accessToken:session?.access_token, offerId:document.id,
      isAccountCurrent:() => requestGateRef.current.isAccountCurrent(scope),
      downloadPdf:() => downloadIabsProfile(supabase, session?.user?.id, document, iabsOptions(scope)),
      createTemporaryFile:() => new File(Paths.cache, 'homeofferflow-iabs.pdf'),
      canPreviewFile:file => File.canPreview(file), previewFile:file => file.preview({title:'My IABS'})
    });
  }, [session?.access_token, session?.user?.id, iabsOptions]);

  const saveProfile = async (values) => {
    const userId = session?.user?.id;
    return saveProfileForCurrentAccount({
      userId,
      isUserCurrent: (requestUserId) => requestGateRef.current.isUserCurrent(requestUserId),
      save: () => saveAgentProfessionalProfile(supabase, userId, values),
      update: (savedProfile) => setWorkspace((current) => mergeProfileForCurrentAccount(
        current,
        userId,
        savedProfile,
        (requestUserId) => requestGateRef.current.isUserCurrent(requestUserId)
      ))
    });
  };

  const loadMyPacketUsage=useCallback(async({isCurrent}={})=>{
    const userId=session?.user?.id,account=requestGateRef.current.captureAccount(userId);
    return loadPacketUsage(supabase,userId,{isCurrent:()=>requestGateRef.current.isAccountCurrent(account)&&(isCurrent?.()??true)});
  },[session?.user?.id]);

  const loadMyBillingCancellation=useCallback(async({isCurrent}={})=>{
    const userId=session?.user?.id,account=requestGateRef.current.captureAccount(userId);
    return loadBillingCancellation(supabase,userId,{isCurrent:()=>requestGateRef.current.isAccountCurrent(account)&&(isCurrent?.()??true)});
  },[session?.user?.id]);
  const confirmMyBillingCancellation=useCallback(async({review,isCurrent})=>{
    const userId=session?.user?.id,account=requestGateRef.current.captureAccount(userId);
    return confirmBillingCancellation(supabase,userId,review,{isCurrent:()=>requestGateRef.current.isAccountCurrent(account)&&(isCurrent?.()??true)});
  },[session?.user?.id]);

  const loadMyBillingHistory=useCallback(async({cursor=null,isCurrent}={})=>{
    const userId=session?.user?.id,account=requestGateRef.current.captureAccount(userId);
    return loadBillingHistory(supabase,userId,{cursor,isCurrent:()=>requestGateRef.current.isAccountCurrent(account)&&(isCurrent?.()??true)});
  },[session?.user?.id]);

  const loadMyAppleRecoveryOptions=useCallback(async({isCurrent}={})=>{
    const userId=session?.user?.id,account=requestGateRef.current.captureAccount(userId);
    return loadNativePurchaseEligibility(supabase,userId,'apple',{isCurrent:()=>requestGateRef.current.isAccountCurrent(account)&&(isCurrent?.()??true)});
  },[session?.user?.id]);
  const loadMyApplePlans=useCallback(async({isCurrent}={})=>{
    const userId=session?.user?.id,account=requestGateRef.current.captureAccount(userId);
    const current=()=>requestGateRef.current.isAccountCurrent(account)&&(isCurrent?.()??true);
    return loadApplePlanOptions({isCurrent:current,loadPrices:loadAppleStorePlanPrices,
      loadOptions:()=>loadNativePurchaseEligibility(supabase,userId,'apple',{isCurrent:current})});
  },[session?.user?.id]);
  const recoverMyApplePurchase=useCallback(async({isCurrent}={})=>{
    const userId=session?.user?.id,account=requestGateRef.current.captureAccount(userId);
    const current=()=>requestGateRef.current.isAccountCurrent(account)&&(isCurrent?.()??true);
    const result=await recoverApplePurchase(supabase,userId,{isCurrent:current});
    if(!current())throw Error('Account changed.');
    await loadProfile();
    if(!current())throw Error('Account changed.');
    return result;
  },[session?.user?.id,loadProfile]);

  const recoverMyApplePendingPurchase=useCallback(async({isCurrent,onProgress,capabilities}={})=>{
    const userId=session?.user?.id,account=requestGateRef.current.captureAccount(userId);
    const current=()=>requestGateRef.current.isAccountCurrent(account)&&(isCurrent?.()??true);
    return runApplePendingRecoveryAction({isCurrent:current,onProgress,
      createSession:options=>createNativeApplePendingRecovery({client:supabase,userId,capabilities,...options,
        refresh:async()=>{if(!current())throw Error('Account changed.');await loadProfile();if(!current())throw Error('Account changed.');}})});
  },[session?.user?.id,loadProfile]);

  const loadMyGoogleRecoveryOptions=useCallback(async({isCurrent}={})=>{
    const userId=session?.user?.id,account=requestGateRef.current.captureAccount(userId);
    return loadNativePurchaseEligibility(supabase,userId,'google',{version:2,isCurrent:()=>requestGateRef.current.isAccountCurrent(account)&&(isCurrent?.()??true)});
  },[session?.user?.id]);
  const loadMyGooglePlans=useCallback(async({isCurrent}={})=>{
    const userId=session?.user?.id,account=requestGateRef.current.captureAccount(userId);
    const current=()=>requestGateRef.current.isAccountCurrent(account)&&(isCurrent?.()??true);
    return loadGooglePlanOptions({isCurrent:current,loadPrices:loadGooglePlayPlanPrices,
      loadOptions:()=>loadNativePurchaseEligibility(supabase,userId,'google',{version:2,isCurrent:current})});
  },[session?.user?.id]);
  const recoverMyGooglePurchase=useCallback(async({isCurrent}={})=>{
    const userId=session?.user?.id,account=requestGateRef.current.captureAccount(userId);
    const current=()=>requestGateRef.current.isAccountCurrent(account)&&(isCurrent?.()??true);
    const result=await recoverGooglePurchase(supabase,userId,{isCurrent:current});
    if(!current())throw Error('Account changed.');
    await loadProfile();
    if(!current())throw Error('Account changed.');
    return result;
  },[session?.user?.id,loadProfile]);

  const openMyBillingPdf=useCallback(async({invoice,action,context,isCurrent})=>{
    const userId=session?.user?.id,account=requestGateRef.current.captureAccount(userId);
    const current=()=>requestGateRef.current.isAccountCurrent(account)&&isCurrent();
    if(!current()||!await nativeOfferCacheCleanupRef.current||!current())throw Error('Invoice context changed.');
    return nativeBillingDocuments.open({context,action,isCurrent:current,load:(owned,signal)=>downloadBillingInvoicePdf(supabase,userId,invoice,{isCurrent:owned,signal,digest:bytes=>Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256,bytes)})});
  },[session?.user?.id]);
  const clearMyBillingPdf=useCallback(({context})=>nativeBillingDocuments.clear(context),[]);

  const openPrivacyPolicyPage = useCallback(() => setPolicyPage('privacy'), []);
  const closePolicyPage=useCallback(()=>setPolicyPage(null),[]);
  const policyModal=<Modal visible={Boolean(policyPage)} animationType="slide" presentationStyle="fullScreen" onRequestClose={closePolicyPage}>
    {policyPage&&(policyPage==='signin_help'?<NativeSignInHelpScreen onBack={closePolicyPage} onPrivacy={openPrivacyPolicyPage} onOpenEmail={url=>Linking.openURL(url)} />:<NativePolicyScreen key={policyPage} policyId={policyPage} onBack={closePolicyPage} onNavigate={setPolicyPage} onOpenEmail={url=>Linking.openURL(url)} />)}
  </Modal>;

  const openAccountDeletionRequestEmail = useCallback(async (accountEmail) => {
    await openAccountDeletionRequest(Linking, accountEmail);
  }, []);

  const openContractReview=useCallback(async()=>{
    if(nativeFlowOpenLockRef.current||nativeFlowRef.current)return false;
    nativeFlowOpenLockRef.current=true;
    const userId=session?.user?.id,account=requestGateRef.current.captureAccount(userId);
    const isCurrent=()=>requestGateRef.current.isAccountCurrent(account);
    try{
      if(!isCurrent())throw Error('Sign in again.');
      const clean=await Promise.all([nativeOfferCacheCleanupRef.current,iabsPickerCacheCleanupRef.current]);
      if(!isCurrent()||clean.some(value=>value!==true))throw Error('Private cleanup unconfirmed.');
      const flow=createContractReviewModel({userId,isCurrent,request:contractReviewApi,scoreRequest:contractTermScoreApi,choosePdf:nativeContractPdf.choose,previewPdf:nativeContractPdf.preview});
      const context={kind:'contract_review',flow,account};nativeFlowRef.current=context;setNativeFlow(context);return true;
    }catch{if(isCurrent())Alert.alert('Couldn’t open contract review','Close the current document and try again. No review was requested.');return false;}
    finally{nativeFlowOpenLockRef.current=false;}
  },[session?.user?.id]);

  const openSupportPage = useCallback(async () => {
    if(nativeFlowOpenLockRef.current||nativeFlowRef.current)return false;
    nativeFlowOpenLockRef.current=true;
    const userId=session?.user?.id,account=requestGateRef.current.captureAccount(userId);
    const isCurrent=()=>requestGateRef.current.isAccountCurrent(account);
    try{
      if(!isCurrent())throw Error('Sign in again.');
      const clean=await Promise.all([nativeOfferCacheCleanupRef.current,iabsPickerCacheCleanupRef.current]);
      if(!isCurrent()||clean.some(value=>value!==true))throw Error('Private cleanup unconfirmed.');
      const flow=nativeSupport.runtime.createSession({userId,isCurrent});
      const context={kind:'support',flow,account};nativeFlowRef.current=context;setNativeFlow(context);return true;
    }catch{if(isCurrent())Alert.alert('Couldn’t open HomeOfferFlow support','Nothing was submitted. Try again after the current document closes.');return false;}
    finally{nativeFlowOpenLockRef.current=false;}
  }, [session?.user?.id]);

  const openSignInSupportPage = useCallback(() => setPolicyPage('signin_help'), []);

  const openAgentOnboardingPage = useCallback(() => {setDemoMode(false);setRegistrationOpen(true);}, []);
  const registrationModal=<Modal visible={registrationOpen&&!session} animationType="slide" presentationStyle="fullScreen" onRequestClose={()=>setRegistrationOpen(false)}>
    {registrationOpen&&!session&&<NativeRegistrationScreen onRegister={authEntry.register} readCooldown={authEntry.cooldownSeconds} onBack={()=>setRegistrationOpen(false)} onTerms={()=>setPolicyPage('terms')} onPrivacy={openPrivacyPolicyPage} />}
  </Modal>;

  if (!authReady) {
    return <SafeAreaView style={styles.safeArea}><View style={styles.centerState}><ActivityIndicator color={colors.accent} /><Text style={styles.stateText}>Opening your secure workspace…</Text></View></SafeAreaView>;
  }
  if (!session && demoMode) return <><SampleWorkspaceScreen onBackToSignIn={() => setDemoMode(false)} onOpenAgentOnboarding={openAgentOnboardingPage} onOpenSignInSupport={openSignInSupportPage} />{registrationModal}{policyModal}</>;
  if (!session) return <><SignInScreen busy={authBusy} message={authMessage} onSubmit={submitMagicLink}
    onEmailChange={() => setAuthMessage({ text: '' })} onOpenPrivacyPolicy={openPrivacyPolicyPage} onOpenAgentOnboarding={openAgentOnboardingPage} onOpenSampleWorkspace={() => setDemoMode(true)} onOpenSignInSupport={openSignInSupportPage} onRequestAccountDeletion={openAccountDeletionRequestEmail} />{registrationModal}{policyModal}</>;

  return (
    <>
      <StatusBar barStyle="light-content" />
      {nativeFlow && nativeFlow.kind !== 'support' && requestGateRef.current.isAccountCurrent(nativeFlow.account)
        ? nativeFlow.kind === 'contract_review'
          ? <NativeContractReviewScreen key={`${nativeFlow.account.userId}:${nativeFlow.account.accountEpoch}`} model={nativeFlow.flow} onClose={()=>closeNativeOffer(nativeFlow)} />
          : nativeFlow.kind === 'disclosures'
          ? <NativeDisclosureWorkspace key={`${nativeFlow.account.userId}:${nativeFlow.account.accountEpoch}`} model={nativeFlow.flow} onClose={()=>closeNativeOffer(nativeFlow)} />
          : nativeFlow.kind === 'packages'
          ? <NativePackageHub key={`${nativeFlow.account.userId}:${nativeFlow.account.accountEpoch}`} flow={nativeFlow.flow} onClose={()=>closeNativeOffer(nativeFlow)} />
          : nativeFlow.kind === 'timeline'
          ? <NativeContractTimelineScreen key={`${nativeFlow.account.userId}:${nativeFlow.account.accountEpoch}`} model={nativeFlow.flow} onClose={()=>closeNativeOffer(nativeFlow)} closeRequestRef={timelineCloseRequestRef} />
          : nativeFlow.kind === 'amendment'
          ? <nativeAmendment.Workspace key={`${nativeFlow.account.userId}:${nativeFlow.account.accountEpoch}`} session={nativeFlow.flow} initialAgreementId={nativeFlow.initialAgreementId} savedActionLabel="Review saved amendment" onClose={()=>closeNativeOffer(nativeFlow)} preview={options=>nativeOfferPacketPreview.open(options)} />
          : nativeFlow.kind === 'consumer'
          ? <nativeConsumer.Workspace key={`${nativeFlow.account.userId}:${nativeFlow.account.accountEpoch}`} session={nativeFlow.flow} initialAgreementId={nativeFlow.initialAgreementId} savedActionLabel="Review saved document" onClose={()=>closeNativeOffer(nativeFlow)} preview={options=>nativeOfferPacketPreview.open(options)} />
          : nativeFlow.kind === 'listing'
          ? <NativeListingWorkspace key={`${nativeFlow.account.userId}:${nativeFlow.account.accountEpoch}`} session={nativeFlow.flow} initialAgreementId={nativeFlow.initialAgreementId} onClose={()=>closeNativeOffer(nativeFlow)} preview={options=>nativeOfferPacketPreview.open(options)} />
          : nativeFlow.kind === 'representation'
          ? <NativeRepresentationWorkspace key={`${nativeFlow.account.userId}:${nativeFlow.account.accountEpoch}`} session={nativeFlow.flow} initialAgreementId={nativeFlow.initialAgreementId} onClose={()=>closeNativeOffer(nativeFlow)} preview={options=>nativeOfferPacketPreview.open(options)} />
          : <NativeOfferFlowScreen key={nativeFlow.flow.interview.key} flow={nativeFlow.flow} onClose={()=>closeNativeOffer(nativeFlow)} onOpenCompletedPdf={openCompletedOfferPdf} onOpenUnsignedPdf={openUnsignedOfferPdf} onRefreshStatus={refreshSigningStatus} />
        : <WorkspaceScreen key={session.user.id} session={session} workspace={workspace} loading={workspaceLoading} loadError={workspaceError} hasLoadedWorkspace={hasLoadedWorkspace} workspaceLoadedAt={workspaceLoadedAt} sessionActionBusy={sessionActionBusy} sessionActionKind={sessionActionKind}
            onRefresh={() => setRefreshVersion((value) => value + 1)} onRefreshProfile={loadProfile} onLoadMoreOffers={loadMoreOffers} loadingMoreOffers={loadingMoreOffers} moreOffersError={moreOffersError} onSearchOlderOffers={searchOlderOffers} onRefreshStatus={refreshSigningStatus} onDownloadCompletedPdf={openCompletedOfferPdf} onOpenUnsignedPdf={openUnsignedOfferPdf} onLoadActivity={loadActivity} onOpenOffer={openOffer} onContinueOffer={continueOfferNatively} onReuseTerms={reuseOfferTerms} onDuplicateOffer={duplicateOffer} onCopiedOfferVisible={acknowledgeCopiedOfferVisible} onStartOffer={startOffer} onOpenDisclosures={openNativeDisclosures} onOpenGuidedForms={openGuidedForms} onOpenAmendment={openNativeAmendment} onOpenContractTimeline={openNativeContractTimeline} amendmentAvailable={Boolean(amendmentAvailability.available&&amendmentAvailability.account&&requestGateRef.current.isAccountCurrent(amendmentAvailability.account))} onOpenRepresentation={openRepresentation} onOpenListingTools={openListingTools} onLoadPreparedDocuments={loadPreparedDocuments} onOpenPreparedDocumentPdf={openPreparedDocumentPdf} onReviewPreparedAgreement={reviewPreparedAgreement} onSignOut={signOut} onRevokeSessions={revokeSessions} onIabsLoad={loadMyIabs} onIabsChoose={chooseMyIabs} onIabsUpload={uploadMyIabs} onIabsRemove={removeMyIabs} onIabsOpenPdf={openMyIabsPdf} onSaveProfile={saveProfile} onLoadPacketUsage={loadMyPacketUsage} onLoadBillingCancellation={loadMyBillingCancellation} onConfirmBillingCancellation={confirmMyBillingCancellation} onLoadBillingHistory={loadMyBillingHistory} onLoadAppleRecoveryOptions={loadMyAppleRecoveryOptions} onRecoverApplePurchase={recoverMyApplePurchase} onRecoverApplePending={recoverMyApplePendingPurchase} onLoadApplePlans={loadMyApplePlans} onLoadGoogleRecoveryOptions={loadMyGoogleRecoveryOptions} onRecoverGooglePurchase={recoverMyGooglePurchase} onLoadGooglePlans={loadMyGooglePlans} onOpenBillingPdf={openMyBillingPdf} onClearBillingPdf={clearMyBillingPdf} onOpenContractReview={openContractReview} onOpenSupport={openSupportPage} onOpenPrivacyPolicy={openPrivacyPolicyPage} onRequestAccountDeletion={openAccountDeletionRequestEmail} />}
      {policyModal}
      <Modal visible={Boolean(nativeFlow?.kind==='support'&&requestGateRef.current.isAccountCurrent(nativeFlow.account))} animationType="slide" presentationStyle="fullScreen" onRequestClose={()=>{if(nativeFlowRef.current===nativeFlow)supportCloseRequestRef.current?.();}}>
        {nativeFlow?.kind==='support'&&requestGateRef.current.isAccountCurrent(nativeFlow.account)&&<View style={{flex:1}}>
          <NativeSupportScreen key={`${nativeFlow.account.userId}:${nativeFlow.account.accountEpoch}`} model={nativeFlow.flow} onClose={()=>closeNativeOffer(nativeFlow)} closeRequestRef={supportCloseRequestRef} />
          {(privacyCoverVisible||captureProtectionAccountId!==session.user.id)&&<View accessibilityLabel="Support privacy cover" accessibilityRole="alert" pointerEvents="auto" style={styles.privacyCover}><Text style={styles.privacyCoverBrand}>HomeOfferFlow</Text></View>}
        </View>}
      </Modal>
      {(privacyCoverVisible || captureProtectionAccountId !== session.user.id) && <View accessibilityLabel="Workspace privacy cover" accessibilityRole="alert" importantForAccessibility="yes" pointerEvents="auto" style={styles.privacyCover}><Text style={styles.privacyCoverBrand}>HomeOfferFlow</Text></View>}
    </>
  );
}

export default function App() {
  return <AppErrorBoundary><HomeOfferFlowApp /></AppErrorBoundary>;
}

const styles = StyleSheet.create({
  appErrorScreen: { flex: 1, justifyContent: 'center', backgroundColor: colors.paper, padding: 24 },
  appErrorContent: { width: '100%', maxWidth: 520, alignSelf: 'center', gap: 12 },
  appErrorButton: { minHeight: 52, borderRadius: 13, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18, marginTop: 8 },
  appErrorWebButton: { minHeight: 48, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  appErrorWebButtonText: { color: colors.accent, fontSize: 14, fontWeight: '700', textDecorationLine: 'underline' },
  appErrorOpenMessage: { color: colors.red, fontSize: 13, lineHeight: 19, textAlign: 'center' },
  safeArea: { flex: 1, backgroundColor: colors.paper },
  privacyCover: { ...StyleSheet.absoluteFillObject, zIndex: 1000, backgroundColor: colors.paper, alignItems: 'center', justifyContent: 'center' },
  privacyCoverBrand: { color: colors.accent, fontSize: 18, fontWeight: '800' },
  signInWrap: { flex: 1 },
  signInScroll: { flex: 1 },
  signInContent: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 28, paddingVertical: 32, maxWidth: 540, width: '100%', alignSelf: 'center' },
  brandMark: { width: 52, height: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent, marginBottom: 26 },
  brandMarkText: { fontSize: 25, fontWeight: '800', color: colors.accentText },
  eyebrow: { color: colors.accent, fontSize: 11, fontWeight: '800', letterSpacing: 1.8, marginBottom: 12 },
  signInTitle: { color: colors.ink, fontSize: 32, lineHeight: 38, fontWeight: '700', letterSpacing: -0.8 },
  bodyCopy: { color: colors.muted, fontSize: 16, lineHeight: 23, marginTop: 14, marginBottom: 32 },
  fieldLabel: { color: colors.ink, fontSize: 13, fontWeight: '700', marginBottom: 8 },
  emailInput: { minHeight: 54, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, borderRadius: 13, paddingHorizontal: 15, color: colors.ink, fontSize: 16 },
  primaryButton: { minHeight: 54, borderRadius: 13, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18, marginTop: 14 },
  signInSubmitContent: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  primaryButtonText: { color: colors.accentText, fontSize: 15, fontWeight: '750' },
  onboardingPrompt: { color: colors.ink, fontSize: 14, fontWeight: '700', marginTop: 14 },
  agentOnboardingButton: { alignSelf: 'flex-start', minHeight: 48, justifyContent: 'center', paddingHorizontal: 2 },
  agentOnboardingText: { color: colors.accent, fontSize: 14, fontWeight: '700', textDecorationLine: 'underline' },
  onboardingFootnote: { color: colors.muted, fontSize: 12, lineHeight: 17, marginTop: -4 },
  onboardingUrl: { color: colors.accent, fontWeight: '700' },
  disabled: { opacity: 0.65 },
  pressed: { opacity: 0.8 },
  message: { minHeight: 24, color: colors.accent, fontSize: 14, lineHeight: 20, marginTop: 12 },
  errorMessage: { color: colors.red },
  signInFootnote: { color: colors.muted, fontSize: 12, lineHeight: 18, marginTop: 12 },
  sampleWorkspaceLink: { alignSelf: 'flex-start', minHeight: 48, justifyContent: 'center', paddingHorizontal: 2, marginTop: 4 },
  sampleWorkspaceLinkText: { color: colors.accent, fontSize: 14, fontWeight: '700', textDecorationLine: 'underline' },
  sampleWorkspaceContent: { flexGrow: 1, paddingHorizontal: 20, paddingTop: 26, paddingBottom: 32, maxWidth: 640, width: '100%', alignSelf: 'center' },
  sampleWorkspaceTitle: { color: colors.ink, fontSize: 29, lineHeight: 35, fontWeight: '750', letterSpacing: -0.5 },
  sampleWorkspaceNotice: { marginTop: 16, padding: 15, borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.card, gap: 5 },
  sampleWorkspaceNoticeTitle: { color: colors.ink, fontSize: 14, fontWeight: '750' },
  sampleWorkspaceNoticeText: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  sampleWorkspaceSectionTitle: { color: colors.ink, fontSize: 19, fontWeight: '750', marginTop: 23, marginBottom: 12 },
  sampleWorkspaceOfferHeading: { flex: 1 },
  sampleWorkspaceStatus: { maxWidth: 142, paddingHorizontal: 9, paddingVertical: 6, borderRadius: 20, backgroundColor: colors.paleBlue },
  sampleWorkspaceStatusText: { color: colors.blue, fontSize: 10, lineHeight: 14, fontWeight: '700', textAlign: 'center' },
  sampleWorkspaceProgress: { color: colors.muted, fontSize: 13, lineHeight: 19, marginTop: 9 },
  policyLink: { color: colors.accent, fontWeight: '700', textDecorationLine: 'underline' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 14, paddingBottom: 16 },
  headerEyebrow: { color: colors.accent, fontSize: 10, fontWeight: '800', letterSpacing: 1.5, marginBottom: 6 },
  headerTitleWrap: { flex: 1, marginRight: 12 },
  headerTitle: { maxWidth: 285, color: colors.ink, fontSize: 23, fontWeight: '700', letterSpacing: -0.4 },
  headerSignOut: { minHeight: 44, borderRadius: 11, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 11, backgroundColor: colors.card },
  headerSignOutText: { color: colors.muted, fontSize: 13, fontWeight: '700' },
  tabBar: { flexDirection: 'row', paddingHorizontal: 20, borderBottomWidth: 1, borderBottomColor: colors.line, backgroundColor: colors.card },
  tab: { minHeight: 48, justifyContent: 'center', paddingVertical: 12, marginRight: 24, borderBottomWidth: 2, borderBottomColor: 'transparent' },
  activeTab: { borderBottomColor: colors.accent },
  tabText: { color: colors.muted, fontSize: 14, fontWeight: '600' },
  activeTabText: { color: colors.accent, fontWeight: '800' },
  offerList: { padding: 18, paddingBottom: 30 },
  emptyList: { flexGrow: 1 },
  listHeading: { paddingHorizontal: 2, paddingTop: 7, paddingBottom: 16 },
  profileSetupNudge: { marginTop: 14, padding: 15, gap: 6, borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.card },
  profileSetupNudgeTitle: { color: colors.ink, fontSize: 15, fontWeight: '700' },
  profileSetupNudgeText: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  profileSetupNudgeActions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 18 },
  profileSetupNudgeAction: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 },
  profileSetupNudgeActionText: { color: colors.accent, fontSize: 14, fontWeight: '700' },
  profileSetupNudgeDismissText: { color: colors.muted, fontSize: 14, fontWeight: '600' },
  startOfferButton: { alignSelf: 'flex-start', minHeight: 48, borderRadius: 11, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16, marginTop: 12 },
  offerQuickActions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10, marginTop: 12 },
  packetActionDock: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingHorizontal: 18, paddingVertical: 10, borderTopWidth: 1, borderTopColor: colors.line, backgroundColor: colors.card },
  packetActionButton: { flex: 1, minWidth: 130, minHeight: 48, borderRadius: 11, borderWidth: 1, borderColor: colors.accent, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  packetActionText: { color: colors.accent, fontSize: 13, fontWeight: '700' },
  startOfferSecondaryButton: { minHeight: 48, borderRadius: 11, borderWidth: 1, borderColor: colors.accent, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 15 },
  startOfferSecondaryText: { color: colors.accent, fontSize: 14, fontWeight: '700' },
  startOfferHint: { color: colors.muted, fontSize: 12, lineHeight: 17, marginTop: 6 },
  draftEditorSafeArea: { flex: 1, backgroundColor: colors.paper },
  draftEditorKeyboard: { flex: 1 },
  draftEditorContent: { paddingHorizontal: 24, paddingTop: 30, paddingBottom: 36, maxWidth: 620, width: '100%', alignSelf: 'center' },
  draftEditorSuccess: { flex: 1, justifyContent: 'center', paddingHorizontal: 24, paddingVertical: 36, maxWidth: 620, width: '100%', alignSelf: 'center' },
  draftEditorTitle: { color: colors.ink, fontSize: 28, lineHeight: 34, fontWeight: '750', letterSpacing: -0.5 },
  draftEditorDescription: { color: colors.muted, fontSize: 15, lineHeight: 22, marginTop: 10, marginBottom: 24 },
  draftEditorInput: { minHeight: 52, borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.card, paddingHorizontal: 14, color: colors.ink, fontSize: 16, marginBottom: 18 },
  draftEditorReadOnlyField: { minHeight: 52, borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.card, paddingHorizontal: 14, justifyContent: 'center', marginBottom: 18 },
  draftEditorReadOnlyText: { color: colors.muted, fontSize: 15 },
  optionalField: { color: colors.muted, fontSize: 12, fontWeight: '500' },
  draftEditorError: { color: colors.red, fontSize: 14, lineHeight: 20, marginVertical: 10 },
  draftEditorNotice: { color: colors.blue, backgroundColor: colors.paleBlue, borderRadius: 8, padding: 12, fontSize: 14, lineHeight: 20, marginVertical: 10 },
  draftEditorPrimaryButton: { minHeight: 52, borderRadius: 12, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18, marginTop: 12 },
  draftEditorSecondaryButton: { minHeight: 48, alignSelf: 'flex-start', justifyContent: 'center', paddingHorizontal: 4, marginTop: 8 },
  draftEditorSecondaryText: { color: colors.accent, fontSize: 14, fontWeight: '700', textDecorationLine: 'underline' },
  sectionTitle: { color: colors.ink, fontSize: 20, fontWeight: '750' },
  sectionCaption: { color: colors.muted, fontSize: 13, marginTop: 5 },
  offerCard: { backgroundColor: colors.card, borderColor: colors.line, borderWidth: 1, borderRadius: 16, padding: 16, marginBottom: 11 },
  offerTopLine: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 },
  offerAddress: { color: colors.ink, fontSize: 16, fontWeight: '700', lineHeight: 21, flex: 1 },
  statusPill: { paddingHorizontal: 9, paddingVertical: 5, borderRadius: 20, maxWidth: 150 },
  statusText: { fontSize: 10, lineHeight: 14, fontWeight: '700' },
  offerBuyer: { color: colors.muted, fontSize: 13, marginTop: 8 },
  offerCoBuyer: { color: colors.muted, fontSize: 12, marginTop: 2 },
  deliveryWarning: { color: colors.red, fontSize: 12, lineHeight: 17, marginTop: 7 },
  offerBottomLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 14, paddingTop: 12, borderTopColor: colors.line, borderTopWidth: 1 },
  offerPrice: { color: colors.ink, fontSize: 15, fontWeight: '700' },
  offerDate: { color: colors.muted, fontSize: 12 },
  offerOpenAction: { alignSelf: 'flex-start', minHeight: 48, justifyContent: 'center', paddingHorizontal: 4 },
  offerActionRow: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16 },
  statusRefreshRow: { marginTop: 6, borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 6 },
  refreshMessage: { color: colors.muted, fontSize: 12, lineHeight: 17, paddingHorizontal: 12 },
  activityToggle: { alignSelf: 'flex-start', minHeight: 48, justifyContent: 'center', paddingHorizontal: 4 },
  activityPageAction: { alignSelf: 'flex-start', minHeight: 48, justifyContent: 'center', paddingHorizontal: 4 },
  activityPanel: { gap: 10, borderTopWidth: 1, borderTopColor: colors.line, marginTop: 8, paddingTop: 12 },
  activityLoading: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  staleWorkspaceNotice: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 18, paddingVertical: 10, backgroundColor: colors.paleBlue },
  staleWorkspaceCopy: { flex: 1, gap: 3 },
  staleWorkspaceText: { color: colors.blue, fontSize: 12, lineHeight: 17 },
  staleWorkspaceFreshness: { color: colors.muted, fontSize: 11, lineHeight: 15 },
  staleWorkspaceAction: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 4 },
  activityItem: { borderLeftWidth: 2, borderLeftColor: colors.paleAccent, paddingLeft: 10 },
  activityLabel: { color: colors.ink, fontSize: 13, fontWeight: '600' },
  activityMeta: { color: colors.muted, fontSize: 12, lineHeight: 17, marginTop: 3 },
  emptyCard: { flex: 1, minHeight: 210, alignItems: 'center', justifyContent: 'center', padding: 28, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, borderRadius: 16 },
  emptyFilterReset: { minHeight: 48, borderRadius: 11, borderWidth: 1, borderColor: colors.accent, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 15, marginTop: 12 },
  emptyTitle: { color: colors.ink, fontSize: 18, fontWeight: '700', textAlign: 'center' },
  emptyText: { color: colors.muted, fontSize: 14, lineHeight: 21, textAlign: 'center', marginTop: 9 },
  offerSearchRow: { flexDirection: 'row', alignItems: 'center', minHeight: 52, borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.card, marginTop: 14, paddingLeft: 14, paddingRight: 8 },
  offerSearchInput: { flex: 1, minHeight: 50, color: colors.ink, fontSize: 15 },
  offerSearchClear: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 10 },
  offerSearchClearText: { color: colors.accent, fontSize: 13, fontWeight: '700' },
  offerStatusFilters: { gap: 8, paddingTop: 10, paddingBottom: 2 },
  offerStatusFilter: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 24, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.card },
  offerStatusFilterSelected: { borderColor: colors.accent, backgroundColor: colors.paleAccent },
  offerStatusFilterText: { color: colors.muted, fontSize: 13, fontWeight: '600' },
  offerStatusFilterTextSelected: { color: colors.accent },
  loadMoreOffersWrap: { alignItems: 'center', paddingVertical: 10 },
  loadMoreOffersProgress: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  loadMoreOffersButton: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 16 },
  loadMoreOffersText: { color: colors.accent, fontSize: 14, fontWeight: '700' },
  moreOffersError: { color: colors.red, fontSize: 13, lineHeight: 19, textAlign: 'center' },
  centerState: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28, gap: 10 },
  stateTitle: { color: colors.ink, fontSize: 18, fontWeight: '700', textAlign: 'center' },
  stateText: { color: colors.muted, fontSize: 14, lineHeight: 21, textAlign: 'center' },
  smallAction: { minHeight: 48, justifyContent: 'center', marginTop: 6, paddingHorizontal: 14 },
  smallActionText: { color: colors.accent, fontSize: 14, fontWeight: '700' },
  profileContent: { padding: 18, paddingBottom: 28, gap: 12 },
  profileRefreshNote: { color: colors.blue, fontSize: 12, lineHeight: 17, paddingHorizontal: 2 },
  profileCard: { padding: 20, borderRadius: 16, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line },
  avatar: { height: 54, width: 54, borderRadius: 27, backgroundColor: colors.paleAccent, alignItems: 'center', justifyContent: 'center', marginBottom: 15 },
  avatarText: { color: colors.accent, fontSize: 22, fontWeight: '800' },
  profileName: { color: colors.ink, fontSize: 20, fontWeight: '700' },
  profileCaption: { color: colors.muted, fontSize: 13, marginTop: 4, marginBottom: 18 },
  profileSetupPrompt: { borderTopWidth: 1, borderTopColor: colors.line, marginTop: 4, paddingTop: 12 },
  profileEditor: { borderTopWidth: 1, borderTopColor: colors.line, marginTop: 12, paddingTop: 14, gap: 8 },
  profileInputGroup: { marginTop: 8 },
  profileInput: { minHeight: 50, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, borderRadius: 11, paddingHorizontal: 13, color: colors.ink, fontSize: 16 },
  profileCancel: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 },
  profileRow: { paddingVertical: 12, borderTopWidth: 1, borderTopColor: colors.line },
  profileLabel: { color: colors.muted, fontSize: 12, marginBottom: 5 },
  profileValue: { color: colors.ink, fontSize: 15, fontWeight: '600' },
  iabsTitle: { color: colors.ink, fontSize: 17, fontWeight: '700', marginBottom: 8 },
  iabsStatus: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  iabsFilename: { color: colors.ink, fontSize: 14, fontWeight: '600', marginTop: 6 },
  iabsFootnote: { color: colors.muted, fontSize: 12, lineHeight: 18, marginTop: 10 },
  iabsWebAction: { alignSelf: 'flex-start', marginTop: 8, minHeight: 48, justifyContent: 'center', paddingHorizontal: 4 },
  iabsWebActionText: { color: colors.accent, fontSize: 14, fontWeight: '700' },
  outlineButton: { minHeight: 50, borderColor: colors.line, borderWidth: 1, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.card, marginTop: 14 },
  outlineButtonText: { color: colors.ink, fontSize: 14, fontWeight: '700' },
  revokeSessionsButton: { minHeight: 48, alignItems: 'center', justifyContent: 'center', marginTop: 3 },
  revokeSessionsText: { color: colors.red, fontSize: 13, fontWeight: '700' },
  profileFootnote: { color: colors.muted, fontSize: 12, lineHeight: 18, textAlign: 'center', marginHorizontal: 20, marginTop: 14 },
  profilePolicyLink: { alignSelf: 'center', minHeight: 48, justifyContent: 'center', paddingHorizontal: 10 }
});
