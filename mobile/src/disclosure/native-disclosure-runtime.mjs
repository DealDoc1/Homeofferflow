import {prepareDisclosureRecovery,projectDisclosureRecovery,resumeDisclosureSigning} from '../api/disclosure-recovery.mjs';
import {disclosureSigningRecipients,prepareDisclosureSigning,projectDisclosureSigningReview,sendDisclosureSigning} from '../api/disclosure-signing.mjs';
import {downloadDisclosureDraftPdf,downloadCompletedDisclosurePdf,downloadDisclosureSigningPdf,downloadDisclosureRecoveryPdf} from '../api/disclosure-draft-pdf.mjs';
import {accountChangedError} from '../auth/session-recovery-fetch.mjs';
import {copyDisclosureIntake, reviewInvitationRecipients, sendDisclosureReviewRequests, disclosureDraftId, loadDisclosureReviewProgress, refreshDisclosureSigningStatus, loadDisclosureDraft, loadDisclosureHistory, loadDisclosureSources, projectDisclosureDraft, saveDisclosureDraft, updateDisclosureDraft} from '../api/disclosure-drafts.mjs';
import {createDisclosureEditModel} from './disclosure-edit-model.mjs';
import {createDisclosureInterviewModel} from './disclosure-interview-model.mjs';
const stores = new WeakMap(), lanes = new WeakMap();
const clone = value => JSON.parse(JSON.stringify(value));
const valid = value => typeof value === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value) && value !== '00000000-0000-0000-0000-000000000000';
const failure = (code, message) => Object.assign(Error(message), {code, customerSafe: true});
const uncertain = () => failure('disclosure_unconfirmed', 'The disclosure save could not be confirmed. Check the same saved reference before trying again.');
const reviewStorageFailure = () => failure('disclosure_review_storage', 'We could not confirm the earlier review request. Check seller review progress before sending another.');
const storageFailure = () => failure('disclosure_storage', 'The disclosure save reference could not be confirmed securely. Check it again before saving.');
const invalid = () => failure('disclosure_answers_invalid', 'Review the disclosure answers and approved sources.');

// The existing shared interview displays a document receipt. This is only a
// presentation adapter: no signature/delivery authority or invented fingerprint.
export function disclosureInterviewReceipt(draft, {userId, draftId, requestId = null} = {}) {
  const saved = projectDisclosureDraft(draft, {userId, draftId});
  if (requestId !== null && !valid(requestId)) throw uncertain();
  return {kind: 'saved_agreement', requestId, draft: saved, agreement: {
    id: saved.id, userId, formCode: 'TREC-55-1', sourceId: saved.intake.disclosureSourceId,
    sourceRevision: saved.sourceRevision, clientNames: [...saved.intake.sellerNames], version: saved.version,
    status: saved.status, editable: saved.editable,
  }};
}

export function createNativeDisclosureRuntime({client, secureStore, uuid, addressRuntime, apiOptions = {}, pdfPreview, timeoutMs = 30000}) {
  if (!client?.auth || !secureStore?.getItemAsync || !secureStore?.setItemAsync || !secureStore?.deleteItemAsync
      || secureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY === undefined || typeof uuid?.v4 !== 'function' || typeof uuid?.v5 !== 'function'
      || !Number.isFinite(timeoutMs) || timeoutMs <= 0) throw TypeError('Native disclosure auth, device-only storage, UUID and timeout adapters are required.');
  if (!stores.has(secureStore)) {
    const options = {keychainService: 'homeofferflow.disclosure-create-requests', keychainAccessible: secureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY};
    stores.set(secureStore, {get: key => secureStore.getItemAsync(key, options), set: (key, value) => secureStore.setItemAsync(key, value, options), remove: key => secureStore.deleteItemAsync(key, options)});
    lanes.set(secureStore, new Map());
  }
  const storage = stores.get(secureStore), pending = lanes.get(secureStore);
  return Object.freeze({createSession({userId, isCurrent, listingWorkspaceId = null}) {
    if (!valid(userId) || typeof isCurrent !== 'function' || listingWorkspaceId !== null && !valid(listingWorkspaceId)) throw TypeError('A fixed native account/listing context is required.');
    let active = true, sources = [], selection = null, model = null, checked = false, prepared = null, addressLookup, editing = null, editUncertain = false, signingReview=null, signingViewed=false;
    const current = () => active && isCurrent(), check = () => {if (!current()) throw accountChangedError();};
    const key = 'hof.disclosure-create.' + userId.toLowerCase() + '.TREC-55-1';
    const idFor = requestId => disclosureDraftId(userId, requestId, (name, namespace) => uuid.v5(name, namespace));
    const guards = more => ({...apiOptions, ...more, isCurrent: () => current() && (more?.isCurrent?.() ?? true)});
    const readReference = async ensure => {ensure(); let value;
      try {value = await storage.get(key);} catch (_) {throw storageFailure();} ensure();
      if (value !== null && value !== undefined && !valid(value)) throw storageFailure();
      return value ?? null;
    };
    // Retain the cross-session lane until even noncancellable storage work has
    // finished. A timeout/dispose cannot let a late write race a new create.
    const operate = (task,limitMs=timeoutMs) => {
      check(); if (pending.has(key)) return Promise.reject(failure('disclosure_pending', 'A disclosure save or recovery check is still running. Wait for it before trying again.'));
      let running = true, timer;
      const ensure = () => {check(); if (!running) throw uncertain();};
      const work = Promise.resolve().then(() => task(ensure));
      const result = Promise.race([work, new Promise((_, reject) => {timer = setTimeout(() => {running = false; reject(uncertain());}, limitMs);})])
        .finally(() => {running = false; clearTimeout(timer);});
      pending.set(key, result);
      work.finally(() => {if (pending.get(key) === result) pending.delete(key);}).catch(() => {});
      return result;
    };
    const receipt = (draft, requestId) => disclosureInterviewReceipt(draft, {userId, draftId: draft.id, requestId});
    return Object.freeze({userId, isCurrent: current,
      async loadSources() {check(); const rows = await loadDisclosureSources(client, userId, guards()); check(); sources = clone(rows); return clone(sources);},
      recover() {return operate(async ensure => {
        checked = false;
        const requestId = await readReference(ensure);
        if (!requestId) {ensure(); checked = true; return {kind: 'none'};}
        const draftId = idFor(requestId), draft = await loadDisclosureDraft(client, userId, draftId, guards({isCurrent: () => {ensure(); return true;}})); ensure();
        if (!draft) {checked = true; return {kind: 'not_found', requestId, draftId};}
        checked = false; prepared = draft; return receipt(draft, requestId);
      });},
      createInterview() {
        check(); if (!checked || prepared) throw failure('disclosure_recovery_required', 'Check the previous disclosure save before starting another.');
        if (model) return model;
        const main = sources.find(row => row.formCode === 'TREC-55-1'), water = sources.find(row => row.formCode === 'TREC-61-0');
        if (!main) throw invalid();
        selection = {main: {...main}, water: water ? {...water} : null};
        model = createDisclosureInterviewModel({userId, waterAvailable: Boolean(water)}); return model;
      },
      startSigning(draft){return operate(async ensure=>{
        const saved=projectDisclosureDraft(draft,{userId,draftId:draft?.id});
        if(!saved.editable||saved.status!=='draft')throw invalid();
        const markerKey='hof.disclosure-signing.'+userId.toLowerCase()+'.'+saved.id.toLowerCase();
        let marker;try{marker=await storage.get(markerKey);}catch(_){throw storageFailure();}ensure();
        if(marker){let parsed;try{parsed=JSON.parse(marker);}catch(_){throw storageFailure();}
          if(parsed.attempted!==true||typeof parsed.version!=='string')throw storageFailure();
          if(parsed.version===saved.version)throw failure('disclosure_signing_unconfirmed','A signing request was already attempted. Reopen this disclosure and check its saved signing status.');}
        const progress=await loadDisclosureReviewProgress(client,userId,saved,guards({isCurrent:()=>{ensure();return true;}}));ensure();
        if(!progress.allSellersReviewed)throw failure('disclosure_seller_review_required','Every seller must review these saved answers before signing. Check seller review progress.');
        signingReview=null;signingViewed=false;return true;
      });},
      prepareSigning(draft,emails){return operate(async ensure=>{
        signingReview=null;signingViewed=false;
        const result=await prepareDisclosureSigning(client,userId,draft,emails,guards({isCurrent:()=>{ensure();return true;}}));ensure();
        signingReview=clone(result);return result;
      },95000);},
      prepareSigningRecovery(draft){return operate(async ensure=>{
        signingReview=null;signingViewed=false;
        const result=await prepareDisclosureRecovery(client,userId,draft,guards({isCurrent:()=>{ensure();return true;}}));ensure();
        const markerKey='hof.disclosure-resume.'+userId.toLowerCase()+'.'+draft.id.toLowerCase();
        let old;try{old=await storage.get(markerKey);}catch(_){throw storageFailure();}ensure();
        if(old){let parsed;try{parsed=JSON.parse(old);}catch(_){throw storageFailure();}
          if(parsed.attempted!==true||!/^[0-9a-f]{64}$/.test(parsed.fingerprint||''))throw storageFailure();
          if(parsed.fingerprint===result.recoveryFingerprint)throw failure('disclosure_recovery_unconfirmed','This saved signing attempt was already continued. Check its existing status before another action.');}
        signingReview=clone(result);return result;
      },95000);},
      async openSigningPdf(draft,review,action='preview'){
        check();if(!pdfPreview?.open||!['preview','print','share'].includes(action)||!signingReview||JSON.stringify(review)!==JSON.stringify(signingReview))throw invalid();
        const recovery=review.nativeDisclosureRecoveryVersion===1;
        const verified=recovery?projectDisclosureRecovery(draft,userId,review):projectDisclosureSigningReview(draft,userId,review.recipients.map(row=>row.email),review);
        const bytes=await (recovery?downloadDisclosureRecoveryPdf:downloadDisclosureSigningPdf)(client,userId,draft,verified,guards());
        try{check();const result=await pdfPreview.open({bytes,action,isCurrent:current,title:'Seller disclosure signing PDF'});check();
          if(action==='preview'&&result?.opened===true)signingViewed=true;return result;
        }finally{bytes.fill(0);}
      },
      sendSigning(draft,review,confirmed){
        check();if(confirmed!==true||!signingViewed||!signingReview||JSON.stringify(review)!==JSON.stringify(signingReview))throw invalid();
        const saved=projectDisclosureDraft(draft,{userId,draftId:draft?.id});
        return operate(async ensure=>{
          if(review.nativeDisclosureRecoveryVersion===1){
            const verified=projectDisclosureRecovery(saved,userId,review);
            const markerKey='hof.disclosure-resume.'+userId.toLowerCase()+'.'+saved.id.toLowerCase();
            const marker=JSON.stringify({fingerprint:verified.recoveryFingerprint,attempted:true});
            return resumeDisclosureSigning(client,userId,saved,verified,{...guards({isCurrent:()=>{ensure();return true;}}),confirmed:true,beforeSend:async()=>{
              let old;try{old=await storage.get(markerKey);}catch(_){throw storageFailure();}ensure();
              if(old){let parsed;try{parsed=JSON.parse(old);}catch(_){throw storageFailure();}
                if(parsed.attempted!==true||!/^[0-9a-f]{64}$/.test(parsed.fingerprint||'')||parsed.fingerprint===verified.recoveryFingerprint)throw uncertain();}
              try{await storage.set(markerKey,marker);if(await storage.get(markerKey)!==marker)throw storageFailure();}catch(_){throw storageFailure();}ensure();
            }});
          }
          const markerKey='hof.disclosure-signing.'+userId.toLowerCase()+'.'+saved.id.toLowerCase();
          const marker=JSON.stringify({version:saved.version,attempted:true});
          return sendDisclosureSigning(client,userId,saved,review,{...guards({isCurrent:()=>{ensure();return true;}}),confirmed:true,beforeSend:async()=>{
            let old;try{old=await storage.get(markerKey);}catch(_){throw storageFailure();}ensure();
            if(old){let parsed;try{parsed=JSON.parse(old);}catch(_){throw storageFailure();}if(parsed.attempted!==true||parsed.version===saved.version)throw uncertain();}
            try{await storage.set(markerKey,marker);if(await storage.get(markerKey)!==marker)throw storageFailure();}catch(_){throw storageFailure();}ensure();
          }});
        },125000);
      },
      prepareReviewInvitation(draft) {return operate(async ensure=>{
        const expected=projectDisclosureDraft(draft,{userId,draftId:draft?.id});
        if(expected.status!=='draft'||!expected.editable)throw invalid();
        const markerKey='hof.disclosure-review.'+userId.toLowerCase()+'.'+expected.id.toLowerCase();
        let marker;try{marker=await storage.get(markerKey);}catch(_){throw reviewStorageFailure();}ensure();
        if(marker!==null&&marker!==undefined){
          let parsed;try{parsed=JSON.parse(marker);}catch(_){throw reviewStorageFailure();}
          if(typeof parsed?.version!=='string'||parsed.attempted!==true)throw reviewStorageFailure();
          if(parsed.version===expected.version)return{blocked:true};
        }
        const progress=await loadDisclosureReviewProgress(client,userId,expected,guards({isCurrent:()=>{ensure();return true;}}));ensure();
        return{blocked:progress.sellers.some(row=>!['not_requested','expired','needs_new_review'].includes(row.state))};
      });},
      sendReviewInvitations(draft,emails) {
        const expected=projectDisclosureDraft(draft,{userId,draftId:draft?.id});
        const recipients=reviewInvitationRecipients(expected,userId,emails);
        return operate(async ensure=>{
          const markerKey='hof.disclosure-review.'+userId.toLowerCase()+'.'+expected.id.toLowerCase();
          const marker=JSON.stringify({version:expected.version,attempted:true});
          return sendDisclosureReviewRequests(client,userId,expected,recipients.map(row=>row.email),{
            ...guards({isCurrent:()=>{ensure();return true;}}),
            beforeSend:async()=>{
              let previous;try{previous=await storage.get(markerKey);}catch(_){throw reviewStorageFailure();}ensure();
              if(previous){let parsed;try{parsed=JSON.parse(previous);}catch(_){throw reviewStorageFailure();}
                if(parsed?.version===expected.version||parsed?.attempted!==true)throw uncertain();}
              try{await storage.set(markerKey,marker);}catch(_){throw reviewStorageFailure();}ensure();
              let readback;try{readback=await storage.get(markerKey);}catch(_){throw reviewStorageFailure();}ensure();
              if(readback!==marker)throw reviewStorageFailure();
            }});
        });
      },
      beginEdit() {
        check(); if (!prepared?.editable || editing || model) throw invalid();
        editing=clone(prepared);editUncertain=false;
        selection={main:{id:editing.intake.disclosureSourceId,revision:editing.sourceRevision}};
        model=createDisclosureEditModel({draft:editing,userId});return model;
      },
      saveEdit(answers) {
        check(); if(!editing||!model||editUncertain)return Promise.reject(failure('disclosure_edit_reopen','Reopen the saved disclosure before saving again. Your entries are kept.'));
        let intake;
        try{const {includeWaterRights,...entered}=answers;
          if(includeWaterRights!==Boolean(editing.intake.waterSourceId))throw invalid();
          intake=copyDisclosureIntake({...editing.intake,...entered});
        }catch(_){return Promise.reject(invalid());}
        const original=clone(editing);
        return operate(async ensure=>{
          editUncertain=true;
          try{
            const saved=await updateDisclosureDraft(client,userId,original,intake,guards({isCurrent:()=>{ensure();return true;}}));ensure();
            prepared=saved;editing=null;return receipt(saved,null);
          }catch(error){if(current()&&['disclosure_answers_invalid','disclosure_source_changed'].includes(error?.code))editUncertain=false;throw error;}
        });
      },
      recoverEdit() {return operate(async ensure=>{
        if(!editing)throw invalid();
        const saved=await loadDisclosureDraft(client,userId,editing.id,guards({isCurrent:()=>{ensure();return true;}}));ensure();
        if(!saved)throw uncertain();
        // A read is not a successful write receipt. Keep entered answers; the
        // agent explicitly reopens the saved copy to choose their next edit.
        prepared=saved;return {...receipt(saved,null),saveConfirmed:false};
      });},
      save(answers) {
        check(); if (!model || !selection || prepared || !checked) return Promise.reject(failure('disclosure_recovery_required', 'Check the previous disclosure save before saving again.'));
        let snapshot;
        try {
          if (!answers || typeof answers !== 'object' || Array.isArray(answers) || Object.keys(answers).sort().join(',') !== 'buyerNames,includeWaterRights,propertyAddress,responseData,sellerNames,waterRightsData'
              || typeof answers.includeWaterRights !== 'boolean' || answers.includeWaterRights && !selection.water) throw invalid();
          const {includeWaterRights, ...entered} = answers;
          snapshot = {intake: copyDisclosureIntake({formCode: 'TREC-55-1', disclosureSourceId: selection.main.id,
            waterSourceId: includeWaterRights ? selection.water.id : null, listingWorkspaceId, ...entered}),
            expectedSourceRevision: selection.main.revision, expectedWaterSourceRevision: includeWaterRights ? selection.water.revision : null};
          if (!includeWaterRights && Object.keys(snapshot.intake.waterRightsData).length) throw invalid();
        } catch (_) {return Promise.reject(invalid());}
        return operate(async ensure => {
          checked = false;
          let requestId = await readReference(ensure);
          if (!requestId) {
            requestId = uuid.v4(); if (!valid(requestId)) throw storageFailure();
            try {await storage.set(key, requestId);} catch (_) {throw storageFailure();} ensure();
            if (await readReference(ensure) !== requestId) throw storageFailure();
          }
          // Even if another process saved under this reference, the server's
          // deterministic owner key compares content and never upserts it.
          let draft;
          try {draft = await saveDisclosureDraft(client, userId, {...snapshot, requestId}, {...guards({isCurrent: () => {ensure(); return true;}}), uuidV5: (name, namespace) => uuid.v5(name, namespace)});}
          catch (error) {if (current() && ['disclosure_answers_invalid', 'disclosure_source_changed'].includes(error?.code)) checked = true; throw error;}
          ensure(); prepared = draft; checked = false; return receipt(draft, requestId);
        });
      },
      openSavedDisclosure(draftId) {return operate(async ensure => {
        checked = false;
        const draft = await loadDisclosureDraft(client, userId, draftId, guards({isCurrent: () => {ensure(); return true;}})); ensure();
        if (!draft) throw failure('disclosure_unavailable', 'This saved disclosure is unavailable. Nothing was changed.');
        model?.dispose(); model=null; editing=null; editUncertain=false; selection=null;
        prepared = draft; checked = false; return receipt(draft, null);
      });},
      async loadHistory(cursor = null) {check(); const page = await loadDisclosureHistory(client, userId, cursor, guards()); check(); return page;},
      getSource() {check(); return selection ? {...selection.main} : null;},
      createAddressLookup() {check(); if (!addressLookup) addressLookup = addressRuntime?.createAddressLookup?.({userId, isCurrent: current}); return addressLookup;},
      async refreshSigningStatus(draft){check();const result=await refreshDisclosureSigningStatus(client,userId,draft,guards());check();return result;},
      async loadReviewProgress(draft){check();const result=await loadDisclosureReviewProgress(client,userId,draft,guards());check();return result;},
      ...(typeof pdfPreview?.open==='function'?{async openCompletedPdf(draft,action='preview'){
        check();if(!['preview','print','share'].includes(action))throw invalid();
        const bytes=await downloadCompletedDisclosurePdf(client,userId,draft,guards());
        try{check();return await pdfPreview.open({bytes,action,isCurrent:current,title:'Signed seller disclosure PDF'});}
        finally{bytes.fill(0);}
      },async openDraftPdf(draft,action='preview'){
        check();if(!['preview','print','share'].includes(action))throw invalid();
        const bytes=await downloadDisclosureDraftPdf(client,userId,draft,guards());
        try{check();return await pdfPreview.open({bytes,action,isCurrent:current,title:'Seller disclosure draft PDF'});}
        finally{bytes.fill(0);}
      }}:{}),
      acknowledgeVisible({draftId, expectedVersion, isVisible}) {
        if (!valid(draftId) || typeof expectedVersion !== 'string' || !expectedVersion || expectedVersion.length > 128 || typeof isVisible !== 'function') return Promise.reject(uncertain());
        return operate(async ensure => {
          const visible = () => {ensure(); if (isVisible() !== true) throw uncertain();};
          visible(); const requestId = await readReference(visible);
          if (!requestId || idFor(requestId) !== draftId) return {acknowledged: false};
          const draft = await loadDisclosureDraft(client, userId, draftId, guards({isCurrent: () => {visible(); return true;}})); visible();
          if (!draft || draft.version !== expectedVersion) throw uncertain();
          if (await readReference(visible) !== requestId) throw uncertain();
          visible(); try {await storage.remove(key);} catch (_) {throw storageFailure();} visible();
          if (await readReference(visible) !== null) throw storageFailure();
          return {acknowledged: true, id: draftId};
        });
      },
      dispose() {active = false; signingReview=null;signingViewed=false; model?.dispose(); model = null; prepared = null; selection = null; sources = []; checked = false; addressLookup = undefined;},
    });
  }});
}
