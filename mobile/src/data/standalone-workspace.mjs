
// A fixed-account session is supplied by the owning navigation route. Opening
// this screen only reads catalog/recovery data; creation remains an explicit
// interview action. Saved-document presentation owns recovery acknowledgment.
export function createStandaloneWorkspace({forms,workspaceTitle,serverVersionCode,interviewSaveProp,interviewSavedProp,refreshDocuments=false,interviewOwnsDiscard=false,allowSavedEditing=false,recoverPendingDelivery=false,savedEditNoun='listing',introduction,React, SafeAreaView, ScrollView, View, Text, Pressable, ActivityIndicator, BackHandler, Alert, InterviewScreen, DocumentReviewScreen, DeliveryReviewScreen, SigningReviewScreen, colors}) {
  if (!Alert?.alert || !InterviewScreen) throw new TypeError('Native interview and discard confirmation are required.');
  const h = React.createElement, {useState, useRef, useEffect} = React;
  const styles = {
    screen: {flex: 1, backgroundColor: colors.paper}, content: {padding: 20},
    title: {color: colors.ink, fontSize: 22, fontWeight: '700', marginVertical: 12},
    text: {color: colors.ink, fontSize: 16, lineHeight: 24, marginBottom: 10},
    card: {padding: 16, marginVertical: 10, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, borderRadius: 10},
    button: {minHeight: 48, padding: 14, marginVertical: 6, backgroundColor: colors.accent, borderRadius: 8, justifyContent: 'center'},
    label: {color: colors.accentText, fontSize: 16, fontWeight: '700'}
  };
  return function StandaloneWorkspace({session, onClose, onOpenSaved, preview, initialAgreementId = null, initialFormCode = null, savedActionLabel}) {
    const ref = useRef(null);
    if (ref.current?.session !== session) ref.current = {session, active: true, busy: false, loading: true, prompt: false, closed: false, hasSaved: false};
    const token = ref.current;
    const current = () => ref.current === token && token.active && !token.closed && session.isCurrent();
    const [snapshot, setSnapshot] = useState({session, loading: true, sources: [], model: null, saved: null, message: ''});
    const [retry, setRetry] = useState(0);
    const state = snapshot.session === session ? snapshot : {loading: true, sources: [], model: null, saved: null, message: ''};
    const canReview = typeof onOpenSaved === 'function' || Boolean(DocumentReviewScreen && typeof preview === 'function' && session.createDocumentReview);
    const update = patch => {if (current()) setSnapshot(old => ({... (old.session === session ? old : {loading:true,sources:[],model:null,saved:null,message:''}), ...patch, session}));};
    useEffect(() => {
      token.active = true;
      return () => {
        token.active = false;
        // React effect replay can reactivate this exact lifetime before cleanup.
        Promise.resolve().then(() => {if (!token.active) session.dispose();});
      };
    }, [session]);
    useEffect(() => {
      let active = true;
      token.loading = true;
      update({loading: true, sources: [], message: ''});
      if (initialAgreementId !== null) {
        session.openSavedAgreement(initialAgreementId).then(async result => {
          if (!active || !current()) return;
          token.loading = false;
          if (result?.agreement?.id !== initialAgreementId) throw Error('Saved agreement identity changed.');
          await open(result);
          if (current()) {token.hasSaved = true; update({loading: false});}
        }).catch(() => {
          if (!active || !current()) return;
          token.loading = false;
          update({loading: false, message: 'Your saved agreement could not be opened. Refresh and try again. Nothing was sent or changed.'});
        });
        return () => {active = false;};
      }
      let pendingChecked=!recoverPendingDelivery;
      (async()=>{
        if(recoverPendingDelivery){
          if(typeof session.recoverPendingDelivery!=='function')throw Error('Signing recovery is unavailable.');
          const result=await session.recoverPendingDelivery();if(!active||!current())return;
          if(result?.kind==='saved_delivery'){
            if(!receiptIsOwned(result,result.agreement?.formCode)||!DeliveryReviewScreen||typeof session.createDeliveryReview!=='function')throw Error('Pending request could not be opened.');
            token.loading=false;await open(result);if(current()){token.hasSaved=true;update({loading:false});}return;
          }
          if(result?.kind!=='none')throw Error('Pending request is unconfirmed.');
          pendingChecked=true;
        }
        const sources=await session.loadSources();if(active&&current()){token.loading=false;update({loading:false,sources});}
      })().catch(error=>{
        if(!active||!current())return;token.loading=false;
        update({loading:false,sources:[],message:!pendingChecked
          ?'Your pending amendment signing request could not be checked. Retry before starting another amendment. The saved reference is kept.'
          :error?.code===serverVersionCode?workspaceTitle+'s are not available in this app version yet. Your saved documents are unchanged.'
          :'Available agreements could not be loaded. Try again. You can still check your last save.'});
      });
      return () => {active = false;};
    }, [session, retry, initialAgreementId]);

    const close = (discardConfirmed = false) => {
      if (!current() || token.busy || token.prompt) return;
      const finish = () => {
        if (!current() || token.busy) return;
        token.closed = true;
        session.dispose();
        onClose();
      };
      if (discardConfirmed && interviewOwnsDiscard || !state.model || token.hasSaved || !Object.values(state.model.getValues()).some(value => typeof value === 'boolean' ? value : String(value).trim())) return finish();
      token.prompt = true;
      Alert.alert('Leave this agreement?', 'Unsaved entries will be discarded. Saved agreements and your recovery reference are kept.', [
        {text: 'Keep editing', style: 'cancel', onPress: () => {token.prompt = false;}},
        {text: 'Leave agreement', style: 'destructive', onPress: () => {token.prompt = false; finish();}}
      ], {cancelable: false});
    };
    useEffect(() => {
      const listener = BackHandler?.addEventListener('hardwareBackPress', () => {
        if (token.busy || state.editLoading) return true;
        if (state.model || state.review || state.delivery || state.signingReview) return false; // Child owns step/back behavior.
        close(); return true;
      });
      return () => listener?.remove();
    }, [session, state.model, state.saved, state.review, state.delivery, state.signingReview]);

    const receiptIsOwned = (result, code) => result?.agreement?.userId === session.userId && result.agreement.formCode === code && typeof result.agreement.id === 'string' && (typeof result.requestId === 'string' || result.requestId === null && (result.kind === 'saved_delivery' || result.kind === 'saved_agreement' && (initialAgreementId === result.agreement.id || allowSavedEditing && state.editAgreementId === result.agreement.id)));
    const choose = async (code, create) => {
      if (!current() || token.busy || token.prompt || state.model || state.saved) return;
      const source = state.sources.find(item => item.formCode === code);
      if (create && (!source || token.loading)) return;
      token.busy = true;
      update({busy: true, message: 'Checking your last save…'});
      try {
        const result = await session.recover(code);
        if (!current()) return;
        if (['saved_agreement','saved_delivery'].includes(result?.kind) && receiptIsOwned(result, code)) {
          token.hasSaved = true;
          update({saved: result, message: ''});
        } else if (['none', 'not_found'].includes(result?.kind)) {
          if (create) {
            const addressLookup = session.createAddressLookup();
            const model = session.createInterview(code), selected = session.getSource();
            update({model, source: selected, addressLookup, message: ''});
          } else update({message: result.kind === 'not_found'
            ? 'No saved agreement was found for your last request. Choose the agreement above to continue with the same save reference.'
            : 'There is no interrupted save to check for this agreement. Your other saved documents are unchanged.'});
        } else throw Error('Recovery not confirmed.');
      } catch {
        update({message: 'Your last save could not be checked. Try again before starting another agreement.'});
      } finally {token.busy = false; update({busy: false});}
    };
    const interviewOperation = async operation => {
      if (!current() || token.prompt || token.busy) throw Error('Agreement workspace closed or busy.');
      const result = await operation();
      if (!current()) throw Error('Agreement workspace closed.');
      if (receiptIsOwned(result, state.source.formCode)) token.hasSaved = true;
      return result;
    };
    useEffect(() => {
      if (!initialFormCode || initialAgreementId !== null || state.loading || token.started || !current()) return;
      if (!Object.hasOwn(forms, initialFormCode)) {token.started = true; update({message:'This document is unavailable. Your saved package is kept.'}); return;}
      if (!state.sources.some(row => row.formCode === initialFormCode)) return;
      token.started = true;
      void choose(initialFormCode, true);
    }, [session, initialFormCode, initialAgreementId, state.loading, state.sources]);
    const open = async result => {
      if (!current() || token.busy || token.prompt) return;
      if (!Object.hasOwn(forms, result?.agreement?.formCode) || !receiptIsOwned(result, result.agreement.formCode) || !canReview) throw Error('Saved agreement could not be opened.');
      token.busy = true; update({busy: true});
      try {
        // No acknowledgment here: a successful navigation callback is not proof
        // that a current owned saved PDF was visibly opened.
        if (result.kind === 'saved_delivery' && DeliveryReviewScreen && session.createDeliveryReview && typeof preview === 'function') {
          const delivery = session.createDeliveryReview({agreementId:result.agreement.id,requestId:null},preview);
          update({delivery,saved:result,model:null});
        } else if (typeof onOpenSaved === 'function') await onOpenSaved(result, {isCurrent: current});
        else {
          const review = session.createDocumentReview({agreementId: result.agreement.id, requestId: state.reviewAcknowledged ? null : result.requestId}, preview);
          update({review, saved: result, model: null});
        }
      } catch {
        update({message: 'Your saved agreement could not be opened. It is unchanged; try again.'});
        throw Error('Saved agreement could not be opened.');
      } finally {token.busy = false; update({busy: false});}
    };
    const editSaved = async () => {
      if (!current() || token.busy || token.prompt || !allowSavedEditing || !session.openEditAgreement || state.review?.getSnapshot().busy || state.delivery?.getSnapshot().busy || state.signingReview?.getSnapshot().busy) return;
      const agreementId = state.saved?.agreement.id;
      if (!agreementId) return;
      token.busy = true; update({editLoading:true});
      try {
        const opened = await session.openEditAgreement(agreementId);
        if (!current()) return;
        if (opened.agreementId !== agreementId || opened.model?.userId !== session.userId) throw Error('Saved agreement changed.');
        state.review?.dispose(); state.delivery?.dispose(); state.signingReview?.dispose(); token.hasSaved = false;
        update({model:opened.model,source:opened.source,addressLookup:opened.addressLookup,editAgreementId:agreementId,saved:null,review:null,delivery:null,signingReview:null,reviewAcknowledged:true,message:''});
      } catch {
        if (!current()) return;
        state.review?.dispose(); state.delivery?.dispose(); state.signingReview?.dispose();
        update({model:null,review:null,delivery:null,signingReview:null,message:`This saved ${savedEditNoun} could not be opened for editing. Reopen its current document or check signing status. Nothing was changed.`});
      } finally {token.busy = false; update({editLoading:false});}
    };
    if (!current()) return null;
    if (state.editLoading) return h(SafeAreaView,{style:styles.screen},h(Text,{style:styles.title},`Opening saved ${savedEditNoun} terms`),h(ActivityIndicator,{color:colors.accent,accessibilityLabel:`Loading saved ${savedEditNoun} terms`}));
    if (state.signingReview) return h(SigningReviewScreen,{review:state.signingReview,onEdit:allowSavedEditing?editSaved:undefined,onBack:()=>{
      if(!current()||token.busy||state.signingReview.getSnapshot().busy)return;
      const reviewAcknowledged=state.signingReview.getSnapshot().recoveryAcknowledged;
      state.signingReview.dispose();update({signingReview:null,reviewAcknowledged});
    }});
    if (state.delivery) return h(DeliveryReviewScreen, {review:state.delivery,onEdit:allowSavedEditing?editSaved:undefined,onBack:()=>{
      if (!current() || token.busy || state.delivery.getSnapshot().busy) return;
      const reviewAcknowledged = state.delivery.getSnapshot().recoveryAcknowledged;
      state.delivery.dispose();update({delivery:null,reviewAcknowledged});
    }});
    if (state.review) return h(DocumentReviewScreen, {review: state.review,
      onReviewSigning:SigningReviewScreen&&typeof session.createSigningReview==='function'&&typeof preview==='function'?()=>{
        if(!current()||token.busy||state.review.getSnapshot().busy)return;
        try{
          const reviewAcknowledged=state.review.getSnapshot().recoveryAcknowledged;
          const signingReview=session.createSigningReview({agreementId:state.saved.agreement.id,requestId:reviewAcknowledged?null:state.saved.requestId},preview);
          state.review.dispose();update({review:null,signingReview,reviewAcknowledged});
        }catch{if(current())Alert.alert('Couldn’t open recipient review','Reopen the saved amendment before continuing. Nothing was sent.');}
      }:undefined,
      onEdit:allowSavedEditing?editSaved:undefined, onSend: DeliveryReviewScreen && session.createDeliveryReview && typeof preview === 'function' ? ()=>{
      if (!current() || token.busy || state.review.getSnapshot().busy) return;
      const reviewAcknowledged = state.review.getSnapshot().recoveryAcknowledged;
      const delivery = session.createDeliveryReview({agreementId:state.saved.agreement.id,requestId:reviewAcknowledged?null:state.saved.requestId},preview);
      state.review.dispose();update({review:null,delivery,reviewAcknowledged});
    }:undefined, onBack: () => {
      if (!current() || token.busy || state.review.getSnapshot().busy) return;
      const reviewAcknowledged = state.review.getSnapshot().recoveryAcknowledged;
      state.review.dispose(); update({review: null, reviewAcknowledged});
    }});
    if (state.model) return h(InterviewScreen, {
      model: state.model, userId: session.userId, sourceId: state.source.id, sourceRevision: state.source.revision,
      editingSavedAgreement:Boolean(state.editAgreementId), addressLookup: state.addressLookup, isCurrent: current, onClose: () => close(interviewOwnsDiscard),
      savedActionLabel,
      [interviewSaveProp]: answers => interviewOperation(() => session.save(answers)),
      ...(refreshDocuments ? {onRefreshDocuments: () => interviewOperation(() => session.refreshDocumentOptions())} : {}),
      onRecover: () => interviewOperation(() => session.recover(state.source.formCode)), [interviewSavedProp]: canReview ? open : undefined
    });
    const button = (label, action, disabled = false) => h(Pressable, {
      accessibilityRole: 'button', accessibilityLabel: label, accessibilityState: {disabled, busy: Boolean(state.busy)},
      disabled, onPress: action, style: styles.button
    }, h(Text, {style: styles.label}, label));
    const disabled = Boolean(state.busy);
    if (initialAgreementId !== null && !state.saved) return h(SafeAreaView, {style: styles.screen}, h(ScrollView, {contentContainerStyle: styles.content},
      h(Text, {accessibilityRole: 'header', style: styles.title}, 'Opening saved agreement'),
      state.loading ? h(ActivityIndicator, {color: colors.accent, accessibilityLabel: 'Checking saved agreement'}) : null,
      state.message ? h(Text, {accessibilityLiveRegion: 'polite', style: styles.text}, state.message) : null,
      !state.loading ? button('Retry saved agreement', () => setRetry(value => value + 1), disabled) : null,
      button('Back to your workspace', close, disabled)));
    return h(SafeAreaView, {style: styles.screen}, h(ScrollView, {contentContainerStyle: styles.content},
      h(Text, {accessibilityRole: 'header', style: styles.title}, state.saved ? 'Your saved agreement' : workspaceTitle),
      state.saved ? h(View, null,
        h(Text, {style: styles.text}, state.saved.kind === 'saved_agreement' ? 'Your last save was recovered. Open the existing agreement to review its current document and signing status.' : 'Your saved agreement is available. Open it to review its current document and signing status.'),
        button(disabled ? 'Opening saved agreement…' : savedActionLabel || 'Open saved agreement', () => {void open(state.saved).catch(() => {});}, disabled || !canReview))
      : h(View, null,
        h(Text, {style: styles.text}, introduction),
        state.loading ? h(ActivityIndicator, {color: colors.accent, accessibilityLabel: 'Loading available agreements'}) : null,
        ...Object.entries(forms).filter(([code]) => !initialFormCode || initialFormCode === code).map(([code, form]) => h(View, {key: code, style: styles.card},
          h(Text, {accessibilityRole: 'header', style: styles.title}, form.title), h(Text, {style: styles.text}, code),
          !state.loading && !state.sources.some(source => source.formCode === code) ? h(Text, {style: styles.text}, 'This agreement is not currently available. Check your last save or refresh the library.') : null,
          button(`Choose ${code}`, () => choose(code, true), disabled || state.loading || !state.sources.some(source => source.formCode === code)),
          button(`Check last save for ${code}`, () => choose(code, false), disabled))),
        !state.loading ? button('Refresh available agreements', () => {if (current() && !token.busy && !token.loading) {token.loading = true; setRetry(value => value + 1);}}, disabled) : null),
      state.message ? h(Text, {accessibilityLiveRegion: 'polite', style: styles.text}, state.message) : null,
      button('Back to your workspace', close, disabled)));
  };
}
