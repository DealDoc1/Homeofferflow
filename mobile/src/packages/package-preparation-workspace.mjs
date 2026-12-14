export function createPackagePreparationWorkspace({React, PreparationScreen, RepresentationWorkspace, ListingWorkspace, ConsumerWorkspace, DisclosureWorkspace, createDisclosureWorkspace, DocumentReviewScreen, createDocumentReview, DeliveryScreen, createDelivery, createRecoveryDocumentReview}) {
  if (![PreparationScreen, RepresentationWorkspace, ListingWorkspace].every(Boolean)) throw TypeError('Native package and form screens are required.');
  const disclosureCode=code=>['TREC-55-1','TREC-61-0'].includes(code);
  const h = React.createElement, {useState, useRef, useEffect} = React;
  return function PackagePreparationWorkspace({model, userId, formRuntime, onBack, onContinue, onDelivered, onPackageVisible}) {
    const ref = useRef(null); if (ref.current?.model !== model) ref.current = {model, active: true, child: null, review: null, delivery: null, reviewInput: null, reviewRecovery: false};
    const token = ref.current, current = () => ref.current === token && token.active && model.isCurrent();
    const [snapshot, setSnapshot] = useState(() => ({model, child: null, review: null, delivery: null, notice: ''}));
    const state = snapshot.model === model ? snapshot : {model, child: null, review: null, delivery: null, notice: ''};
    const update = changes => {if (current()) setSnapshot(old => ({...(old.model === model ? old : {model, child: null, notice: ''}), ...changes}));};
    useEffect(() => {token.active = true; return () => {token.active = false; Promise.resolve().then(() => {if (!token.active) {token.child?.dispose(); void token.review?.dispose().catch(() => {}); void Promise.resolve(token.delivery?.dispose()).catch(() => {}); model.dispose();}});};}, [model]);
    const acknowledgeViewed = typeof formRuntime?.acknowledgeViewed === 'function'
      ? input => formRuntime.acknowledgeViewed({...input, userId, isCurrent: () => current() && input.isCurrent()}) : undefined;
    const prepare = async context => {
      if (!current() || token.child) throw Error('This package workspace is closed or busy.');
      let child;
      if(disclosureCode(context.documentCode)&&DisclosureWorkspace&&typeof createDisclosureWorkspace==='function'){
        const saved=model.getSnapshot().package;
        if(saved?.transaction!=='seller'||context.package?.id!==saved.id||context.package?.version!==saved.version||!saved.documents.includes(context.documentCode))throw Error('Refresh the selected seller package.');
        const disclosure=createDisclosureWorkspace({userId,isCurrent:current});
        child={kind:'disclosure',formCode:context.documentCode,model:disclosure,dispose:()=>disclosure.dispose()};
      }else child = await formRuntime.open({...context, userId, isCurrent: current});
      if (!current()) {child.dispose(); return;}
      if (child.kind === 'consumer' && !ConsumerWorkspace) {child.dispose(); throw Error('This consumer document could not open.');}
      token.child = child; update({child, notice: ''});
    };
    const close = (child, result = null) => {
      if (!current() || token.child !== child) return;
      if (result && !child.accepts(result)) throw Error('The saved form could not be confirmed.');
      token.child = null; child.dispose();
      update({child: null, notice: child.kind==='disclosure' ? 'Choose a matching seller-reviewed disclosure below. Opening or saving answers does not add it to the package or request signatures.' : result ? result.kind === 'saved_delivery' || result.agreement.documentId
        ? 'This form has an existing signing request. No new signature request was sent.'
        : 'The saved form is available. Choose a matching saved form to include it in this package.' : ''});
      void model.load();
    };
    if (!current()) return null;
    if (state.delivery) return h(DeliveryScreen, {model: state.delivery, onComplete: onDelivered,
      onClose: () => {if (!current() || token.delivery !== state.delivery) return; void Promise.resolve(state.delivery.dispose()).catch(() => {}); onBack?.();},
      onReviewSaved: createRecoveryDocumentReview ? input => {
        if (!current() || token.delivery !== state.delivery) return false;
        const child = createRecoveryDocumentReview({userId, isCurrent: current, input, acknowledgeViewed});
        if (!current()) {void child.dispose().catch(() => {}); return false;}
        void Promise.resolve(state.delivery.dispose()).catch(() => {}); token.delivery = null;
        token.review = child; token.reviewInput = input; token.reviewRecovery = true;
        update({delivery: null, review: child}); return true;
      } : undefined,
      onBack: () => {
        if (!current() || token.delivery !== state.delivery || !state.delivery.getSnapshot().canReview) return;
        const child = (token.reviewRecovery ? createRecoveryDocumentReview : createDocumentReview)({userId, isCurrent: current, input: token.reviewInput, acknowledgeViewed});
        void Promise.resolve(state.delivery.dispose()).catch(() => {}); token.delivery = null; token.review = child;
        update({delivery: null, review: child});
      }});
    const confirm = DeliveryScreen && createDelivery ? async receipt => {
      if (!current() || !token.review || token.delivery) return false;
      const child = createDelivery({userId, isCurrent: current, packageId: receipt.review.packageId, receipt});
      if (!current()) {void Promise.resolve(child.dispose()).catch(() => {}); return false;}
      const previous = token.review; token.review = null; token.delivery = child;
      void previous.dispose().catch(() => {}); update({review: null, delivery: child}); return true;
    } : onContinue;
    if (state.review) return h(DocumentReviewScreen, {model: state.review, onContinue: confirm,
      onBack: () => {if (!current() || token.review !== state.review) return;
        if (token.reviewRecovery) {
          const child = createDelivery({userId, isCurrent: current, packageId: token.reviewInput.packageId});
          void state.review.dispose().catch(() => {}); token.review = null; token.delivery = child;
          update({review: null, delivery: child});
        } else {void state.review.dispose().catch(() => {}); token.review = null; model.edit(); update({review: null});}}});
    if (state.child) {
      const child = state.child;
      if(child.kind==='disclosure')return h(DisclosureWorkspace,{model:child.model,onClose:()=>close(child),backLabel:'Back to document package'});
      const Workspace = child.kind === 'representation' ? RepresentationWorkspace : child.kind === 'consumer' ? ConsumerWorkspace : ListingWorkspace;
      if (!Workspace) throw Error('The consumer workspace is required for this form.');
      return h(Workspace, {key: child.formCode, session: child.session, initialFormCode: child.formCode,
        savedActionLabel: 'Return to document package',
        onClose: () => close(child), onOpenSaved: result => close(child, result)});
    }
    const review = DocumentReviewScreen && createDocumentReview ? async ({package: saved, selection}) => {
      if (!current() || token.review || token.child) return false;
      const child = createDocumentReview({userId, isCurrent: current, acknowledgeViewed, input: {packageId: saved.id, expectedVersion: saved.version,
        agreementIds: selection.agreementIds, disclosureIds: selection.disclosureIds}});
      if (!current()) {void child.dispose().catch(() => {}); return false;}
      token.reviewRecovery = false; token.reviewInput = {packageId: saved.id, expectedVersion: saved.version, agreementIds: [...selection.agreementIds], disclosureIds: [...selection.disclosureIds]};
      token.review = child; update({review: child, notice: ''}); return true;
    } : onContinue;
    return h(PreparationScreen, {model, ownsModel: false, onPackageVisible, notice: state.notice, onBack, onContinue: review,
      canPrepareDocument: code => disclosureCode(code) ? Boolean(DisclosureWorkspace&&createDisclosureWorkspace&&model.getSnapshot().package?.transaction==='seller') : formRuntime.supports(code, model.getSnapshot().package?.transaction), onPrepare: prepare});
  };
}
