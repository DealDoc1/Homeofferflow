import {disclosureSigningRecipients} from '../api/disclosure-signing.mjs';
import {reviewInvitationRecipients} from '../api/disclosure-drafts.mjs';
import {accountChangedError} from '../auth/session-recovery-fetch.mjs';
import {savedDisclosureSections} from './saved-disclosure-content.mjs';
const clone = value => JSON.parse(JSON.stringify(value));
export function createDisclosureWorkspace({runtime, userId, isCurrent, isVisible}) {
  if (typeof runtime?.createSession !== 'function' || typeof isCurrent !== 'function' || typeof isVisible !== 'function') throw TypeError('A native disclosure account and visibility context is required.');
  let active = true, session, interview, source, addressLookup, busy = false, attemptedVisible = false, editMode = false;
  const current = () => active && isCurrent(), listeners = new Set();
  const freshSession = () => {session?.dispose(); session = runtime.createSession({userId, isCurrent: current}); interview = null; source = null; addressLookup = null; editMode = false;};
  freshSession();
  let state = {route: 'history', phase: 'idle', items: [], nextCursor: null, query: '', error: '', recoveryError: '', recoveredId: null, saved: null, acknowledgementError: '', acknowledged: false, pdfMessage: '', reviewProgress: null, reviewInvitation:null, signingPlan:null, signingRefreshUnconfirmed:false, signingStatus:null};
  const snapshot = () => current() ? {...clone(state), busy, interview, source: source ? {...source} : null, addressLookup,
    canResumeSigning:state.route==='saved'&&state.saved?.status==='draft'&&!state.saved.editable&&!state.signingPlan&&!state.signingRefreshUnconfirmed&&typeof session.prepareSigningRecovery==='function',
    canPrepareSigning:state.route==='saved'&&state.saved?.status==='draft'&&state.saved?.editable&&!state.signingPlan&&!['editing','confirm','attempted'].includes(state.reviewInvitation?.phase)&&typeof session.startSigning==='function',
    canRequestReview:state.route==='saved'&&state.saved?.status==='draft'&&state.saved?.editable&&!state.reviewInvitation&&!state.signingPlan&&typeof session.prepareReviewInvitation==='function',
    canOpenDraftPdf: state.route==='saved'&&state.saved?.status==='draft'&&state.saved?.editable&&typeof session.openDraftPdf==='function',
    canRefreshSigning: state.route==='saved'&&['draft','sent','signed'].includes(state.saved?.status)&&!state.saved.editable&&!state.signingRefreshUnconfirmed&&(!state.signingPlan||state.signingPlan.phase==='sent')&&typeof session.refreshSigningStatus==='function',
    canOpenCompletedPdf: state.route==='saved'&&state.saved?.status==='signed'&&!state.saved.editable&&typeof session.openCompletedPdf==='function',
    editMode, visibleItems: clone(state.items.filter(row => `${row.propertyAddress} ${row.sellerNames.join(' ')}`.toLocaleLowerCase().includes(state.query.trim().toLocaleLowerCase())))}
    : {route: 'inactive', items: [], visibleItems: [], busy: false};
  const emit = () => {if (current()) for (const fn of listeners) try {fn(snapshot());} catch (_) { /* Observers cannot change saved work. */ }};
  const operation = async task => {
    if (!current() || busy) return false;
    busy = true; emit();
    try {return await task();}
    catch (error) {if (current()) state.error = error?.customerSafe ? error.message : 'The disclosure could not be opened. Your saved work is unchanged.'; return false;}
    finally {if (current()) {busy = false; emit();}}
  };
  const check = () => {if (!current()) throw accountChangedError();};
  const recovery = async () => {
    try {const result = await session.recover(); check(); state.recoveredId = result.agreement?.id || null; state.recoveryError = ''; return result;}
    catch (error) {check(); state.recoveryError = 'Your last save could not be checked. Check it again before starting another disclosure.'; throw error;}
  };
  const page = async more => {
    const requested = more ? state.nextCursor : null;
    try {
      const result = await session.loadHistory(requested); check();
      const existing = more ? state.items : [], ids = new Set(existing.map(row => row.id));
      if (result.items.some(row => ids.has(row.id))) throw Error('The disclosure list changed.');
      state.items = [...existing, ...result.items]; state.nextCursor = result.nextCursor; state.phase = 'ready'; state.error = ''; return true;
    } catch (_) {check(); state.phase = state.items.length ? 'ready' : 'error'; state.error = 'Saved disclosures could not be refreshed. Your list is kept. Try again; opening checks the latest saved version.'; return false;}
  };
  const showSaved = async id => {const result = await session.openSavedDisclosure(id); check();
    state.saved = result.draft; state.pdfMessage='';state.reviewProgress=null;state.reviewInvitation=null;state.signingPlan=null;state.signingRefreshUnconfirmed=false;state.signingStatus=null; state.route = 'saved'; state.error = ''; state.acknowledgementError = ''; state.acknowledged = false; attemptedVisible = false; return true;};
  const confirmVisible = (expected = null) => {
    if (!current() || busy || state.route !== 'saved' || attemptedVisible || !isVisible()
        || expected && (expected.draftId !== state.saved.id || expected.version !== state.saved.version)) return Promise.resolve(false);
    return operation(async () => {
    if (state.route !== 'saved' || attemptedVisible || !isVisible()) return false;
    attemptedVisible = true;
    try {
      await session.acknowledgeVisible({draftId: state.saved.id, expectedVersion: state.saved.version, isVisible: () => current() && state.route === 'saved' && isVisible()}); check();
      state.acknowledged = true; state.acknowledgementError = ''; return true;
    } catch (_) {check(); state.acknowledgementError = 'The saved version could not be confirmed. Reopen the disclosure before starting another.'; return false;}
  });};
  const interviewOperation = async task => {
    if (!current() || state.route !== 'interview' || busy) throw Error('This disclosure interview is unavailable.');
    busy = true; emit();
    try {const result = await task(); check(); return result;}
    finally {if (current()) {busy = false; emit();}}
  };
  return Object.freeze({userId, isCurrent: current, getSnapshot: snapshot,
    subscribe(fn) {listeners.add(fn); return () => listeners.delete(fn);},
    load() {return operation(async () => {if (state.route !== 'history') return false;
      state.phase = 'loading'; try {await recovery();} catch (_) {check();} return page(false);});},
    loadMore() {return operation(async () => state.route === 'history' && state.nextCursor ? page(true) : false);},
    setQuery(value) {if (!current() || typeof value !== 'string') return false; state.query = value.slice(0,180); emit(); return true;},
    open(id) {return operation(async () => {
      if (state.route !== 'history' || !state.items.some(row => row.id === id) && state.recoveredId !== id) return false;
      return showSaved(id);
    });},
    start() {return operation(async () => {
      if (state.route !== 'history') return false;
      const result = await recovery(); check();
      if (result.agreement) return showSaved(result.agreement.id);
      await session.loadSources(); check(); interview = session.createInterview(); source = session.getSource(); addressLookup = session.createAddressLookup();
      state.route = 'interview'; state.error = ''; return true;
    });},
    edit() {return operation(async () => {
      if(state.route!=='saved'||!state.saved.editable)return false;
      // Re-read before editing; the original version remains the CAS token.
      await showSaved(state.saved.id);check();
      if(!state.saved.editable)return false;
      interview=session.beginEdit();source=session.getSource();addressLookup=session.createAddressLookup();editMode=true;
      state.route='interview';state.error='';return true;
    });},
    save: answers => interviewOperation(() => editMode ? session.saveEdit(answers) : session.save(answers)),
    recoverInterview: () => interviewOperation(() => editMode ? session.recoverEdit() : session.recover()),
    openSaved(result) {return operation(async () => {
      if (state.route !== 'interview' || result?.draft?.userId !== userId || result.agreement?.id !== result.draft.id) return false;
      return showSaved(result.draft.id);
    });},
    refreshSigningStatus(){return operation(async()=>{
      if(state.route!=='saved'||!['draft','sent','signed'].includes(state.saved.status)||state.saved.editable||state.signingRefreshUnconfirmed||(state.signingPlan&&state.signingPlan.phase!=='sent')||typeof session.refreshSigningStatus!=='function')return false;
      state.error='';state.signingStatus=null;
      try{
        const result=await session.refreshSigningStatus(clone(state.saved));check();
        state.saved=result.draft;state.signingStatus=result.signingStatus;state.reviewProgress=null;state.pdfMessage='';state.acknowledgementError='';state.acknowledged=false;attemptedVisible=false;return true;
      }catch(error){if(current())state.signingRefreshUnconfirmed=true;throw error;}
    });},
    reviewExistingSigning(){return operation(async()=>{
      if(state.route!=='saved'||state.saved?.status!=='draft'||state.saved.editable||state.signingPlan||state.signingRefreshUnconfirmed||typeof session.prepareSigningRecovery!=='function')return false;
      state.error='';
      const result=await session.prepareSigningRecovery(clone(state.saved));check();
      state.signingPlan={phase:'review',recovery:true,emails:[],review:result,viewed:false,confirmed:false};state.signingStatus=null;return true;
    });},
    startSigning(){return operation(async()=>{
      if(state.route!=='saved'||!state.saved.editable||state.signingPlan||['editing','confirm','attempted'].includes(state.reviewInvitation?.phase)||typeof session.startSigning!=='function')return false;
      await session.startSigning(clone(state.saved));check();state.error='';state.reviewInvitation=null;
      state.signingPlan={phase:'contacts',emails:[...state.saved.intake.sellerNames,...state.saved.intake.buyerNames].map(()=>''),review:null,viewed:false,confirmed:false};return true;
    });},
    setSigningEmail(index,value){
      if(!current()||busy||state.signingPlan?.phase!=='contacts'||!Number.isInteger(index)||index<0||index>=state.signingPlan.emails.length||typeof value!=='string')return false;
      state.signingPlan.emails[index]=value.slice(0,254);state.error='';emit();return true;
    },
    prepareSigning(){return operation(async()=>{
      if(state.route!=='saved'||state.signingPlan?.phase!=='contacts')return false;
      disclosureSigningRecipients(state.saved,userId,state.signingPlan.emails);
      const result=await session.prepareSigning(clone(state.saved),[...state.signingPlan.emails]);check();
      state.signingPlan={phase:'review',emails:[],review:result,viewed:false,confirmed:false};state.error='';return true;
    });},
    openSigningPdf(action='preview'){return operation(async()=>{
      if(state.route!=='saved'||state.signingPlan?.phase!=='review')return false;
      state.error='';const result=await session.openSigningPdf(clone(state.saved),clone(state.signingPlan.review),action);check();
      if(action==='preview'&&result?.opened===true)state.signingPlan.viewed=true;return true;
    });},
    confirmSigning(value){
      if(!current()||busy||state.signingPlan?.phase!=='review'||!state.signingPlan.viewed||typeof value!=='boolean')return false;
      state.signingPlan.confirmed=value;emit();return true;
    },
    cancelSigning(){
      if(!current()||busy||!['contacts','review'].includes(state.signingPlan?.phase))return false;
      state.signingPlan=null;state.error='';emit();return true;
    },
    sendSigning(){return operation(async()=>{
      if(state.route!=='saved'||state.signingPlan?.phase!=='review'||!state.signingPlan.viewed||!state.signingPlan.confirmed)return false;
      const review=clone(state.signingPlan.review);state.signingPlan={phase:'attempted'};state.error='';
      try{const result=await session.sendSigning(clone(state.saved),review,true);check();
        state.saved=result.draft;state.signingPlan={phase:'sent',recipientCount:result.recipientCount,testMode:result.testMode};state.reviewProgress=null;state.pdfMessage='';state.acknowledged=false;state.acknowledgementError='';attemptedVisible=false;return true;
      }catch(error){if(current())state.signingPlan={phase:'unconfirmed'};throw error;}
    });},
    prepareSellerReview(){return operation(async()=>{
      if(state.route!=='saved'||!state.saved.editable||typeof session.prepareReviewInvitation!=='function'||state.reviewInvitation||state.signingPlan)return false;
      state.error='';const result=await session.prepareReviewInvitation(clone(state.saved));check();
      state.reviewInvitation=result.blocked?{phase:'blocked'}:{phase:'editing',emails:state.saved.intake.sellerNames.map(()=>''),recipients:null};return true;
    });},
    setReviewEmail(index,value){
      if(!current()||busy||state.route!=='saved'||state.reviewInvitation?.phase!=='editing'||!Number.isInteger(index)||index<0||index>=state.reviewInvitation.emails.length||typeof value!=='string')return false;
      state.reviewInvitation.emails[index]=value.slice(0,254);state.error='';emit();return true;
    },
    reviewRecipients(){
      if(!current()||busy||state.route!=='saved'||state.reviewInvitation?.phase!=='editing')return false;
      try{state.reviewInvitation.recipients=reviewInvitationRecipients(state.saved,userId,state.reviewInvitation.emails);state.reviewInvitation.phase='confirm';state.error='';}
      catch(error){state.error=error.customerSafe?error.message:'Review the seller email addresses.';emit();return false;}
      emit();return true;
    },
    cancelSellerReview(){
      if(!current()||busy||!['editing','confirm'].includes(state.reviewInvitation?.phase))return false;
      state.reviewInvitation=null;state.error='';emit();return true;
    },
    sendSellerReview(){return operation(async()=>{
      if(state.route!=='saved'||!state.saved.editable||state.reviewInvitation?.phase!=='confirm')return false;
      const emails=state.reviewInvitation.recipients.map(row=>row.email);state.reviewInvitation={phase:'attempted'};state.error='';
      try{const result=await session.sendReviewInvitations(clone(state.saved),emails);check();
        state.reviewInvitation={phase:'accepted',recipientCount:result.recipientCount};state.reviewProgress=null;return true;
      }catch(error){if(current())state.reviewInvitation={phase:'unconfirmed'};throw error;}
    });},
    checkSellerReview(){return operation(async()=>{
      if(state.route!=='saved'||typeof session.loadReviewProgress!=='function')return false;
      state.reviewProgress=null;state.error='';
      const result=await session.loadReviewProgress(clone(state.saved));check();state.reviewProgress=result;return true;
    });},
    openCompletedPdf(action='preview'){return operation(async()=>{
      if(state.route!=='saved'||state.saved.status!=='signed'||state.saved.editable||typeof session.openCompletedPdf!=='function')return false;
      state.pdfMessage='';state.error='';
      const result=await session.openCompletedPdf(clone(state.saved),action);check();
      state.pdfMessage=action==='preview'&&result?.opened===true?'Completed disclosure PDF opened.':action==='print'&&result?.dialogOpened===true?'Print dialog opened for the completed disclosure.':action==='share'&&result?.dialogOpened===true?'Share dialog opened for the completed disclosure.':'';
      return Boolean(state.pdfMessage);
    });},
    openDraftPdf(action='preview'){return operation(async()=>{
      if(state.route!=='saved'||state.saved.status!=='draft'||!state.saved.editable||typeof session.openDraftPdf!=='function')return false;
      state.pdfMessage='';state.error='';
      const result=await session.openDraftPdf(clone(state.saved),action);check();
      state.pdfMessage=action==='preview'&&result?.opened===true?'Unsigned draft PDF opened.':action==='print'&&result?.dialogOpened===true?'Print dialog opened for the unsigned draft.':action==='share'&&result?.dialogOpened===true?'Share dialog opened for the unsigned draft.':'';
      return Boolean(state.pdfMessage);
    });},
    confirmVisible,
    reloadSaved() {return operation(async () => state.route === 'saved' ? showSaved(state.saved.id) : false);},
    backToHistory() {return operation(async () => {
      freshSession(); state.route = 'history'; state.saved = null; state.reviewInvitation=null; state.signingPlan=null; state.reviewProgress=null; state.phase = 'loading'; state.error = ''; state.acknowledgementError = '';
      try {await recovery();} catch (_) {check();} return page(false);
    });},
    savedSections() {check(); return state.saved ? savedDisclosureSections(state.saved,userId) : [];},
    dispose() {active = false; session.dispose(); listeners.clear(); interview = null; source = null; addressLookup = null; state = {route:'inactive',items:[],saved:null};},
  });
}
