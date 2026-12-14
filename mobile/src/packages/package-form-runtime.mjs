import {projectNativePackageDraft, projectNativePackageReview, projectNativePackageRecoveryReview} from '../api/custom-document-packages.mjs';
const bothParty=code=>['TXR-1905','TXR-1948','TXR-1917','TXR-1954','TXR-1953','TXR-1919','TXR-1914'].includes(code);
const clone = value => JSON.parse(JSON.stringify(value));
const kinds = Object.freeze({'TXR-1507': 'representation', 'TXR-1501': 'representation', 'TXR-1101': 'listing', 'TXR-1102': 'listing', 'TXR-1506': 'consumer', 'TXR-1508': 'consumer', 'TREC-62-0': 'consumer', 'TREC-38-8': 'consumer', 'TXR-1905': 'consumer','TXR-1948':'consumer','TXR-1917':'consumer','TXR-1954':'consumer','TXR-1953':'consumer','TXR-1919':'consumer','TXR-1914':'consumer'});
const noticeParties = Object.freeze({'TREC-62-0': 'seller', 'TREC-38-8': 'buyer'});
export const packageNoticeTransaction = code => noticeParties[code] || null;
const uuid = value => typeof value === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
export function createPackageFormRuntime({packageRuntime, representationRuntime, listingRuntime, consumerRuntime}) {
  if ([packageRuntime, representationRuntime, listingRuntime].some(value => typeof value?.createSession !== 'function')) throw TypeError('Native package and form runtimes are required.');
  const supports = (code, transaction) => (!bothParty(code)||!transaction||['buyer','seller'].includes(transaction)) && (!packageNoticeTransaction(code) || !transaction || transaction === packageNoticeTransaction(code)) && Object.hasOwn(kinds, code) && (kinds[code] !== 'consumer' || typeof consumerRuntime?.createSession === 'function');
  return Object.freeze({supports,
    async acknowledgeViewed({userId, review: raw, documentIndex, isCurrent}) {
      if (typeof isCurrent !== 'function' || !isCurrent()) throw Error('The account changed.');
      const input = {packageId: raw?.packageId, expectedVersion: raw?.expectedVersion, agreementIds: raw?.agreementIds, disclosureIds: raw?.disclosureIds,
        ...(raw?.nativePackageRecoveryVersion === 1 ? {expectedDocumentId: raw.documentId, expectedRequestFingerprint: raw.requestFingerprint} : {})};
      const review = (raw?.nativePackageRecoveryVersion === 1 ? projectNativePackageRecoveryReview : projectNativePackageReview)({...raw, nativePackageReviewVersion: 1}, userId, input);
      if (!Number.isInteger(documentIndex) || !review.documents[documentIndex]) throw Error('Choose a viewed package PDF.');
      const row = review.documents[documentIndex];
      if (row.sourceKind !== 'agreement' || !supports(row.formCode)) return {acknowledged: false};
      const runtime = kinds[row.formCode] === 'representation' ? representationRuntime : kinds[row.formCode] === 'consumer' ? consumerRuntime : listingRuntime;
      const session = runtime.createSession({userId, isCurrent});
      try {
        if (typeof session.acknowledgeVisibleSource !== 'function' || !isCurrent()) throw Error('The saved-form recovery check is unavailable.');
        const result = await session.acknowledgeVisibleSource({formCode: row.formCode, agreementId: row.sourceId, expectedVersion: row.sourceVersion});
        if (!isCurrent()) throw Error('The account changed.'); return result;
      } finally {session.dispose();}
    },
    async open({userId, package: input, documentCode, isCurrent}) {
      if (typeof isCurrent !== 'function' || !isCurrent() || !supports(documentCode)) throw Error('Choose an available native form.');
      const requested = projectNativePackageDraft(input, {userId, packageId: input?.id});
      if (!supports(documentCode, requested.transaction)) throw Error('Prepare this notice from a package for its signing clients.');
      let active = true, base, model, openedPackage;
      const current = () => active && isCurrent(), check = () => {if (!current()) throw Error('This package interview is closed.');};
      const verifier = packageRuntime.createSession({userId, isCurrent: current});
      const verify = async () => {
        check(); const saved = await verifier.loadSaved(requested.id); check();
        if (!saved || saved.id !== requested.id || saved.version !== requested.version) throw Error('Refresh the saved package before preparing this form.');
        const plan = await verifier.loadPreparation({packageId: saved.id, expectedVersion: saved.version}); check();
        if (!plan.canPrepare || !plan.selectionValid || plan.package.id !== saved.id || plan.package.version !== saved.version || !plan.package.documents.includes(documentCode)) throw Error('This form cannot be prepared in the current package.');
        if (openedPackage && JSON.stringify(plan.package) !== JSON.stringify(openedPackage)) throw Error('Refresh the changed package before saving this form.');
        return plan.package;
      };
      try {
        const saved = await verify(); check(); openedPackage = clone(saved);
        base = (kinds[documentCode] === 'representation' ? representationRuntime : kinds[documentCode] === 'consumer' ? consumerRuntime : listingRuntime).createSession({userId, isCurrent: current});
        const codeCheck = code => {check(); if (code !== documentCode) throw Error('Return to the package before choosing another form.');};
        const session = Object.freeze({userId, isCurrent: current,
          async loadSources() {check(); const rows = await base.loadSources(); check(); return rows.filter(row => row.formCode === documentCode);},
          async recover(code) {codeCheck(code); const result = await base.recover(code); check(); return result;},
          createInterview(code) {
            codeCheck(code); if (model) return model;
            const opened = base.createInterview(code), names = saved.clientInfo.parties.map(row => row.name);
            if (kinds[code] === 'representation') {
              opened.set('clientOne', names[0]); opened.set('clientTwo', names[1] || '');
              if (code === 'TXR-1501' && names.length === 1) opened.set('clientEmail', saved.clientInfo.parties[0].email);
              // Selection is explicit in the package, but the notice's separate
              // acknowledgement still belongs to the agent and stays unchecked.
              const notice = opened.getFields().find(row => row.name === 'includeInformationNotice');
              if (saved.documents.includes('TXR-1506') && notice && !notice.disabled) {
                opened.set('includeInformationNotice', true); opened.set('noticeConsumerRole', saved.transaction);
              }
            } else if (kinds[code] === 'consumer') {
              const prefix = bothParty(code) ? saved.transaction : code === 'TXR-1506' ? 'consumer' : code === 'TREC-62-0' ? 'seller' : code === 'TREC-38-8' ? 'buyer' : 'customer';
              opened.set(prefix + 'One', names[0]); opened.set(prefix + 'Two', names[1] || '');
              if(bothParty(code)){opened.set(prefix+'OneEmail',saved.clientInfo.parties[0].email);if(names[1])opened.set(prefix+'TwoEmail',saved.clientInfo.parties[1].email);}
              if (code === 'TXR-1506') opened.set('consumerRole', saved.transaction);
              else opened.set('propertyAddress', saved.clientInfo.propertyAddress);
            } else {
              const prefix = code === 'TXR-1101' ? 'seller' : 'landlord';
              opened.set(prefix + '_one', names[0]); opened.set(prefix + '_two', names[1] || '');
              opened.set('client_email', saved.clientInfo.parties[0].email); opened.set('client_email_2', saved.clientInfo.parties[1]?.email || '');
              opened.set('property_address', saved.clientInfo.propertyAddress);
            }
            model = opened; return model;
          },
          getSource() {check(); const source = base.getSource(); if (source.formCode !== documentCode) throw Error('The form source changed.'); return source;},
          createAddressLookup() {check(); return base.createAddressLookup();},
          async save(answers) {
            check(); const snapshot = clone(answers);
            if (JSON.stringify(bothParty(documentCode)?snapshot[saved.transaction==='buyer'?'buyerNames':'sellerNames']:snapshot.clientNames) !== JSON.stringify(saved.clientInfo.parties.map(row => row.name))) throw Object.assign(Error('Use the clients saved in this package. Edit the package to change them.'),bothParty(documentCode)?{code:'standalone_answers_invalid',customerSafe:true}:{});
            if(bothParty(documentCode)){const offset=saved.transaction==='buyer'?0:snapshot.buyerNames.length; if(JSON.stringify(snapshot.signerEmails?.slice(offset,offset+saved.clientInfo.parties.length))!==JSON.stringify(saved.clientInfo.parties.map(p=>p.email)))throw Object.assign(Error('Use the saved client signing emails.'),{code:'standalone_answers_invalid',customerSafe:true});}
            await verify(); check(); const result = await base.save(snapshot); check(); return result;
          },
          ...(typeof base.refreshDocumentOptions === 'function' ? {async refreshDocumentOptions() {check(); const result = await base.refreshDocumentOptions(); check(); return result;}} : {}),
          // Deliberately expose no delivery, sending or acknowledgement method.
          // Parent packet/PDF review owns signing and visible-document cleanup.
          dispose() {if (!active) return; active = false; verifier.dispose(); base.dispose();},
        });
        return Object.freeze({kind: kinds[documentCode], formCode: documentCode, packageId: saved.id, version: saved.version, session,
          accepts(result) {return current() && (['saved_agreement', 'saved_delivery'].includes(result?.kind) || result?.kind === undefined && uuid(result?.requestId))
            && result.agreement?.userId === userId && result.agreement.formCode === documentCode && uuid(result.agreement.id);},
          dispose: () => session.dispose()});
      } catch (failure) {active = false; verifier.dispose(); base?.dispose(); throw failure;}
    }});
}
