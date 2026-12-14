(function (root) {
  const transactions = ['buyer', 'seller', 'tenant', 'landlord'];
  const transactionLabels = {
    buyer: 'Buyer purchase',
    seller: 'Seller sale',
    tenant: 'Tenant representation',
    landlord: 'Landlord lease',
  };
  const packageStatusLabels = {
    draft: 'Draft', ready_for_review: 'Ready for review', sent: 'Sent for signature',
    signed: 'Fully signed', void: 'Ended', failed: 'Needs attention',
  };
  const signatureStatusOnly = new Set(['sent', 'signed', 'void']);
  const groups = [
    ['representation', 'Representation'], ['listing_representation', 'Listing agreements'],
    ['consumer_notice', 'Consumer information'], ['agent_information', 'Agent profile documents'],
    ['showing', 'Showings'], ['seller_disclosure', 'Seller disclosures'], ['rental_disclosure', 'Rental disclosures'],
    ['purchase_addendum', 'Purchase addenda'], ['purchase_notice', 'Contract notices'],
  ];
  const openers = {
    'TXR-1101': ['hofOpenTxr1101Draft', 'relationships'], 'TXR-1102': ['hofOpenTxr1102Draft', 'relationships'],
    'TXR-1501': ['hofOpenTxr1501Draft', 'relationships'], 'TXR-1507': ['hofOpenTxr1507Draft', 'relationships'],
    'TXR-1506': ['hofOpenTxr1506Draft', 'relationships'], 'TXR-1508': ['hofOpenTxr1508Draft', 'relationships'],
    'TXR-1905': ['hofOpenTxr1905Draft', 'relationships'], 'TXR-1914': ['hofOpenTxr1914Draft', 'relationships'],
    'TXR-1917': ['hofOpenTxr1917Draft', 'relationships'], 'TXR-1919': ['hofOpenTxr1919Draft', 'relationships'],
    'TXR-1948': ['hofOpenTxr1948Draft', 'relationships'], 'TXR-1953': ['hofOpenTxr1953Draft', 'relationships'],
    'TXR-1954': ['hofOpenTxr1954Draft', 'relationships'], 'TREC-62-0': ['hofOpenTrec620Draft', 'relationships'],
    'TREC-38-8': ['hofOpenTrec388Draft', 'relationships'], 'TREC-39-11': ['hofOpenTrec3911Draft', 'relationships'],
    'TREC-55-1': ['openSellerDisclosureDraftWorkspace', 'seller'], 'TREC-61-0': ['openSellerDisclosureDraftWorkspace', 'seller'],
  };
  const prefillableFormCodes = new Set(['TXR-1501', 'TXR-1506', 'TXR-1507', 'TXR-1101', 'TXR-1102']);
  function listingPackageReview(item) {
    const packet = item?.listingPacket;
    if (!packet) return '';
    const section = (title, rows) => Array.isArray(rows) && rows.length
      ? `<p><strong>${esc(title)}</strong></p><ul>${rows.map(text => `<li>${esc(text)}</li>`).join('')}</ul>` : '';
    return section('Included with this listing', packet.included)
      + section('Not included; prepare separately', packet.pending)
      + (packet.otherDocuments ? `<p><strong>Other documents to prepare separately:</strong> ${esc(packet.otherDocuments)}</p>` : '')
      + section('Remaining delivery steps', packet.remainingActions);
  }
  function preparedPackageSigningAvailability(item) {
    const availability = item?.signingAvailability === undefined ? 'available' : item.signingAvailability;
    if (availability === 'available') return { enabled: true, note: '' };
    if (availability === 'this_package') return { enabled: true, note: 'Saved for this package’s signature request' };
    if (availability === 'other_request') return { enabled: false, note: 'Already used in another signature request. Prepare a new copy.' };
    return { enabled: false, note: 'Signing availability could not be confirmed. Refresh your saved forms.' };
  }
  function preparedCandidateCodes(item) {
    return Array.isArray(item?.documentCodes) ? item.documentCodes : [item?.formCode];
  }
  function validateCustomPackageClientParties(parties) {
    if (!Array.isArray(parties) || parties.length < 1 || parties.length > 2) {
      return { valid: false, index: 0, field: 'clientName', message: 'Add one or two clients to this package.' };
    }
    const names = new Set();
    const emails = new Set();
    for (const [index, party] of parties.entries()) {
      const name = typeof party?.name === 'string' ? party.name.trim().replace(/\s+/g, ' ') : '';
      const email = typeof party?.email === 'string' ? party.email.trim().toLowerCase() : '';
      if (!name || name.length > 180) {
        return { valid: false, index, field: 'clientName', message: 'Enter each client’s full name (180 characters or fewer).' };
      }
      if (name.toLowerCase() && names.has(name.toLowerCase())) {
        return { valid: false, index, field: 'clientName', message: 'Each client must be listed only once.' };
      }
      if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return { valid: false, index, field: 'clientEmail', message: 'Enter a valid email address for each client.' };
      }
      if (emails.has(email)) {
        return { valid: false, index, field: 'clientEmail', message: 'Use a different email address for each client.' };
      }
      names.add(name.toLowerCase());
      emails.add(email);
    }
    return { valid: true };
  }
  let pendingClientPrefill = null;
  let customPackageReturnFocus = null;
  root.hofClearCustomDocumentPackage = () => {
    pendingClientPrefill = null;
    customPackageReturnFocus = null;
    root.hofCustomDocumentPackageSelection = null;
    document.getElementById('hofCustomDocumentPackage')?.remove();
    document.querySelectorAll('[data-custom-package-return]').forEach(action => action.remove());
  };
  root.hofSetCustomPackageClientPrefill = ({ packageId, formCode, clientNames } = {}) => {
    pendingClientPrefill = null;
    if (!packageId || !prefillableFormCodes.has(formCode) || !Array.isArray(clientNames)) return false;
    const names = clientNames.map(name => String(name || '').trim().slice(0, 180)).filter(Boolean).slice(0, 2);
    if (!names.length) return false;
    pendingClientPrefill = { packageId: String(packageId), formCode, names, expiresAt: Date.now() + 120_000 };
    return true;
  };
  root.hofConsumeCustomPackageClientNames = formCode => {
    if (!pendingClientPrefill) return [];
    if (Date.now() > pendingClientPrefill.expiresAt) { pendingClientPrefill = null; return []; }
    if (pendingClientPrefill.formCode !== formCode) return [];
    const names = pendingClientPrefill.names.slice();
    pendingClientPrefill = null;
    return names;
  };
  root.hofApplyCustomPackageClientNames = (modal, formCode, fieldNames) => {
    const names = root.hofConsumeCustomPackageClientNames(formCode);
    names.forEach((name, index) => {
      const fieldName = fieldNames?.[index];
      const field = fieldName && modal?.querySelector(`[name="${fieldName}"]`);
      if (field && !field.value) field.value = name;
    });
    return names.length;
  };
  const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const token = () => root.hofAuth?.session?.access_token || '';
  const api = async (action, payload = {}, signal) => {
    const response = await fetch('/api/admin-dashboard', {
      method: 'POST',
      signal,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` },
      body: JSON.stringify({ action, ...payload }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(result.error || 'We couldn’t complete that request. Please try again.');
      error.status = response.status;
      throw error;
    }
    return result;
  };
  const safeError = (error, fallback) => root.hofCustomerActionError?.(error, fallback) || fallback;

  function showPackageReturnAction(tab, transaction, packageId) {
    if (!packageId) return null;
    const panelId = tab === 'seller' ? 'accountPanelSeller' : 'accountPanelRelationships';
    const panel = document.getElementById(panelId);
    if (!panel) return null;
    document.querySelectorAll('[data-custom-package-return]').forEach(action => action.remove());
    const action = document.createElement('aside');
    action.className = 'account-card hof-custom-package-return';
    action.dataset.customPackageReturn = 'true';
    action.setAttribute('role', 'region');
    action.setAttribute('aria-label', 'Return to saved custom document package');
    const copy = document.createElement('p');
    copy.textContent = 'Your package draft is saved. After saving this form, return here to prepare another form or review the signers.';
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'btn-secondary';
    button.textContent = 'Return to saved package';
    button.addEventListener('click', () => root.hofOpenCustomDocumentPackage(transaction, packageId, button));
    action.append(copy, button);
    panel.prepend(action);
    return button;
  }

  function filterPackageDocumentOptions(choices, query) {
    const normalize = value => String(value || '').normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '').toLowerCase()
      .replace(/\b(txr|trec)[\s-]+(?=\d)/g, '$1').trim();
    const terms = normalize(query).split(/\s+/).filter(Boolean);
    let total = 0;
    let visible = 0;
    choices.querySelectorAll('.hof-custom-package-group').forEach(group => {
      let groupVisible = 0;
      group.querySelectorAll('[data-package-document-option]').forEach(option => {
        total += 1;
        const text = normalize(option.dataset.packageSearch);
        const matches = terms.every(term => text.includes(term));
        option.hidden = !matches;
        if (matches) { visible += 1; groupVisible += 1; }
      });
      group.hidden = groupVisible === 0;
    });
    return { total, visible };
  }

  function packageDocumentEligibility(item, transaction, iabsProfileStatus, selectedCodes = new Set()) {
    const selected = selectedCodes instanceof Set
      ? selectedCodes
      : new Set(Array.isArray(selectedCodes) ? selectedCodes : []);
    const supportedTransactions = (Array.isArray(item?.transactions) ? item.transactions : [])
      .map(type => transactionLabels[type] || type);
    const fitsTransaction = Array.isArray(item?.transactions) && item.transactions.includes(transaction);
    const iabsSelected = item?.code === 'IABS' && selected.has('IABS');
    const packageReady = (item?.availability === 'ready' && item?.package_mode !== 'separate_only')
      || (item?.code === 'IABS' && (iabsProfileStatus === 'available' || iabsSelected));
    const missingRequirements = (Array.isArray(item?.requires) ? item.requires : [])
      .filter(code => !selected.has(code));
    const baseEnabled = fitsTransaction && packageReady;
    const enabled = baseEnabled && missingRequirements.length === 0;
    let details;
    if (!fitsTransaction) {
      details = supportedTransactions.length
        ? `For ${supportedTransactions.join(' or ')}`
        : 'Not available for this transaction';
    } else if (item?.package_mode === 'separate_only') {
      details = 'Available separately; opens its own preparation and signing workflow';
    } else if (baseEnabled && missingRequirements.length) {
      details = `Requires ${missingRequirements.join(', ')} in the same package`;
    } else if (item?.package_mode === 'reviewed_disclosure') {
      details = 'Requires every seller’s current review; named buyer receipts use the separate disclosure workflow';
    } else if (item?.code === 'IABS') {
      details = iabsProfileStatus === 'available'
        ? 'Information only; appended after the selected forms without signature fields'
        : iabsProfileStatus === 'needs_setup' && iabsSelected
          ? 'Your saved IABS is missing. Upload it again or remove it from this package.'
          : iabsProfileStatus === 'needs_setup'
            ? 'Upload your brokerage-approved IABS under My IABS before including it'
          : 'Could not confirm your saved IABS yet';
    } else if (enabled) {
      details = 'Available in its current workflow';
    } else {
      details = ({
        source_only: 'In the library; guided preparation is not ready yet',
        release_candidate: 'Being verified; not available to prepare yet',
        public_reference: 'Public reference, not a signature document',
      }[item?.availability] || 'Not available to prepare yet');
    }
    return { fitsTransaction, baseEnabled, enabled, missingRequirements, details };
  }

  function showIabsProfileSetup(container, close) {
    const action = document.createElement('div');
    action.className = 'hof-agreement-wide hof-custom-package-iabs-setup';
    const message = document.createElement('p');
    message.textContent = 'Your saved IABS is not set up yet. Add your brokerage-approved PDF under My IABS before including it in this package.';
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'btn-secondary';
    button.textContent = 'Open My IABS profile';
    button.addEventListener('click', () => {
      close();
      root.showAccountTab?.('profile');
      const focusUpload = (attempt = 0) => {
        const input = document.getElementById('agentIabsFile');
        if (!input && attempt < 10) {
          root.setTimeout?.(() => focusUpload(attempt + 1), 100);
          return;
        }
        const card = document.getElementById('agentIabsProfileCard');
        card?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
        input?.focus?.({ preventScroll: true });
      };
      root.setTimeout?.(() => focusUpload(), 0);
    });
    action.appendChild(message);
    action.appendChild(button);
    container.prepend(action);
    return button;
  }

  function showIabsProfileRetry(container, retry) {
    const action = document.createElement('div');
    action.className = 'hof-agreement-wide hof-custom-package-iabs-setup';
    const message = document.createElement('p');
    message.textContent = 'We couldn’t confirm your saved IABS. You can prepare other documents while you retry the check.';
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'btn-secondary';
    button.textContent = 'Retry IABS check';
    button.addEventListener('click', async () => {
      button.disabled = true;
      button.textContent = 'Checking…';
      let completed = false;
      try { completed = await retry(); } catch (_) {}
      if (!completed && button.isConnected) {
        button.disabled = false;
        button.textContent = 'Retry IABS check';
      }
    });
    action.appendChild(message);
    action.appendChild(button);
    container.prepend(action);
    return button;
  }

  function focusIabsAfterStatusRefresh(choices, status, fallback) {
    const target = status === 'available'
      ? choices.querySelector('input[value="IABS"]')
      : choices.querySelector('.hof-custom-package-iabs-setup button');
    const control = target || fallback;
    control?.focus?.({ preventScroll: true });
    return Boolean(control);
  }

  function showRecentPackageLoadError(container, retry) {
    container.hidden = false;
    const message = document.createElement('p');
    message.setAttribute('role', 'status');
    message.setAttribute('aria-live', 'polite');
    message.textContent = 'Saved packages could not be loaded. Your drafts have not changed. You can still choose documents or try again.';
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'btn-secondary';
    button.textContent = 'Try loading saved packages again';
    button.addEventListener('click', () => retry(button));
    container.replaceChildren(message, button);
  }

  function showPreparedPackageFormsLoadError(container, messageText, retry) {
    const message = document.createElement('p');
    message.setAttribute('role', 'status');
    message.setAttribute('aria-live', 'polite');
    message.textContent = messageText;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'btn-secondary';
    button.textContent = 'Try loading saved forms again';
    button.addEventListener('click', () => retry(button));
    container.replaceChildren(message, button);
    return button;
  }

  function preparedFormUpdatedLabel(updatedAt) {
    if (typeof updatedAt !== 'string' || !updatedAt) return '';
    const timestamp = new Date(updatedAt);
    if (!Number.isFinite(timestamp.getTime())) return '';
    return ` · Updated ${timestamp.toLocaleString(undefined, {dateStyle: 'medium', timeStyle: 'medium'})}`;
  }

  async function readPackageData(action, payload = {}) {
    const controller = new AbortController();
    const timeout = root.setTimeout(() => controller.abort(), 30000);
    try {
      return await api(action, payload, controller.signal);
    } finally {
      root.clearTimeout(timeout);
    }
  }

  async function fetchPreparedPackageDrafts(packageId, includeDisclosures = false) {
    const result = await readPackageData('list_agent_document_package_prepared_drafts', { ...(packageId ? { packageId } : {}), ...(includeDisclosures ? { includeDisclosures: true } : {}) });
    if (!Array.isArray(result.drafts)) throw new Error('Saved forms response was incomplete.');
    return result.drafts;
  }

  function showPackageDraftSaveConflict(container, reload) {
    const region = document.createElement('div');
    region.dataset.packageSaveConflict = 'true';
    region.className = 'hof-custom-package-form-list';
    const message = document.createElement('p');
    message.setAttribute('role', 'status');
    message.setAttribute('aria-live', 'polite');
    message.textContent = 'This draft changed after you opened it. Your edits are still on this screen. Reloading will replace them with the latest saved version.';
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'btn-secondary';
    button.textContent = 'Reload latest saved package';
    button.addEventListener('click', () => reload(button));
    region.append(message, button);
    const previous = container.querySelector('[data-package-save-conflict]');
    if (previous) previous.replaceWith(region);
    else container.appendChild(region);
    return button;
  }

  function createCustomPackageRequestId(cryptoApi = root.crypto) {
    if (typeof cryptoApi?.randomUUID === 'function') return cryptoApi.randomUUID();
    if (typeof cryptoApi?.getRandomValues !== 'function') return null;
    const bytes = cryptoApi.getRandomValues(new Uint8Array(16));
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes, value => value.toString(16).padStart(2, '0')).join('');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  }

  function customPackageCreateAttempt(payload, pending, createId = createCustomPackageRequestId) {
    const fingerprint = JSON.stringify(payload);
    if (!pending || pending.fingerprint !== fingerprint) return { fingerprint, id: createId() };
    return pending;
  }

  async function loadCustomPackageStartupData(loadCatalog, loadDraft, loadRecent) {
    void loadRecent();
    const saved = loadDraft ? await loadDraft() : null;
    const catalog = signatureStatusOnly.has(saved?.draft?.status) || saved?.draft?.creationPending === true ? null : await loadCatalog();
    return [catalog, saved];
  }

  function customPackageStatusForSignWell(status) {
    if (status === 'Buyer Signatures Complete') return 'signed';
    if (['Declined', 'Expired', 'Cancelled'].includes(status)) return 'void';
    if (status === 'Draft - not sent') return 'draft';
    return 'sent';
  }

  function showPackageCreationPending(container, check) {
    const message = document.createElement('p');
    message.setAttribute('role', 'status'); message.setAttribute('aria-live', 'polite');
    message.textContent = 'Delivery is unconfirmed for this saved signing attempt. Check its saved status before trying again. If it remains unconfirmed, contact support from your dashboard.';
    const button = document.createElement('button');
    button.type = 'button'; button.className = 'btn-secondary'; button.textContent = 'Check saved signing attempt';
    button.addEventListener('click', async () => {
      if (button.disabled) return;
      button.disabled = true; button.textContent = 'Checking…';
      try {await check();}
      catch (_) {message.textContent = 'The saved status could not be checked. Your attempt is kept. Try checking again.';}
      finally {if (button.isConnected) {button.disabled = false; button.textContent = 'Check saved signing attempt';}}
    });
    container.replaceChildren(message, button);
    return button;
  }

  function bindModalKeyboard(dialog, close) {
    dialog.addEventListener('keydown', event => {
      if (event.key === 'Escape') { event.preventDefault(); close(); return; }
      if (event.key !== 'Tab') return;
      const controls = Array.from(dialog.querySelectorAll('button:not(:disabled), input:not(:disabled), summary'))
        .filter(control => !control.closest('[hidden], [inert]') &&
          !control.matches('details:not([open]) > :not(summary), details:not([open]) > :not(summary) *') &&
          control.getClientRects().length > 0);
      if (!controls.length) { event.preventDefault(); return; }
      const active = document.activeElement;
      if (event.shiftKey && (active === dialog || active === controls[0])) {
        event.preventDefault(); controls.at(-1).focus();
      } else if (!event.shiftKey && (active === dialog || active === controls.at(-1))) {
        event.preventDefault(); controls[0].focus();
      }
    });
  }

  function openForm(modal, transaction, item, clientInfo, packageId) {
    const target = openers[item.code];
    if (!target || typeof root[target[0]] !== 'function') {
      const status = modal.querySelector('#hofCustomPackageStatus');
      if (status) status.textContent = `We couldn’t open ${item.name}. Your document choices are still here. Please try again.`;
      return;
    }
    root.hofSetCustomPackageClientPrefill({});
    modal.remove();
    customPackageReturnFocus = null;
    if (prefillableFormCodes.has(item.code)) {
      root.hofSetCustomPackageClientPrefill({
        packageId,
        formCode: item.code,
        clientNames: (clientInfo?.parties || []).map(party => party.name),
      });
    }
    root.showAccountTab?.(target[1]);
    showPackageReturnAction(target[1], transaction, packageId);
    const accountEpoch = root.__hofAccountProfileEpoch;
    root.setTimeout(() => Promise.resolve().then(() => {
      if (accountEpoch === root.__hofAccountProfileEpoch) return root[target[0]]();
    }).catch(error => {
      const status = document.getElementById('agentWorkflowStartStatus');
      if (status) status.textContent = safeError(error, `We couldn’t open ${item.name}. Please try again.`);
    }), 0);
  }

  root.hofOpenCustomDocumentPackage = async function (transaction, savedId = null, focusOrigin = null) {
    customPackageReturnFocus = focusOrigin instanceof HTMLElement
      ? focusOrigin
      : document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const returnFocus = customPackageReturnFocus;
    document.getElementById('hofCustomDocumentPackage')?.remove();
    if (!transactions.includes(transaction)) {
      const chooser = document.createElement('div');
      chooser.id = 'hofCustomDocumentPackage'; chooser.className = 'hof-agreement-modal';
      chooser.innerHTML = '<div class="hof-agreement-dialog" role="dialog" aria-modal="true" aria-labelledby="hofCustomPackageTitle" tabindex="-1"><p class="hof-agent-question-step">Custom Document Package</p><h3 id="hofCustomPackageTitle">What type of transaction is this?</h3><p>We’ll show documents that fit this client and engagement.</p><div class="hof-custom-package-transaction-grid">' + transactions.map(type => `<button type="button" class="btn-secondary" data-package-transaction="${type}">${esc(transactionLabels[type])}</button>`).join('') + '</div><div class="hof-agreement-footer"><button type="button" class="btn-secondary" data-package-close>Close</button></div></div>';
      document.body.appendChild(chooser);
      const close = () => {
        chooser.remove();
        customPackageReturnFocus = null;
        if (returnFocus?.isConnected) returnFocus.focus({ preventScroll: true });
      };
      chooser.querySelector('[data-package-close]').addEventListener('click', close);
      chooser.addEventListener('click', event => { if (event.target === chooser) close(); });
      const dialog = chooser.querySelector('[role="dialog"]');
      bindModalKeyboard(dialog, close);
      chooser.querySelectorAll('[data-package-transaction]').forEach(button => button.addEventListener('click', () => {
        root.hofOpenCustomDocumentPackage(button.dataset.packageTransaction, null, returnFocus);
      }));
      chooser.querySelector('[data-package-transaction]')?.focus();
      return chooser;
    }

    const modal = document.createElement('div');
    modal.id = 'hofCustomDocumentPackage'; modal.className = 'hof-agreement-modal';
    modal.innerHTML = '<div class="hof-agreement-dialog hof-custom-package-dialog" role="dialog" aria-modal="true" aria-labelledby="hofCustomPackageTitle" tabindex="-1"><p class="hof-agent-question-step">Custom Document Package</p><h3 id="hofCustomPackageTitle">Choose the documents you need</h3><p id="hofCustomPackageIntro">Loading your document library and saved drafts…</p><section id="hofCustomPackageSaved" class="hof-custom-package-saved" aria-label="Saved custom document packages" hidden></section><div id="hofCustomPackageSearchWrap" class="hof-custom-package-search" hidden><label for="hofCustomPackageSearch">Find a document</label><input id="hofCustomPackageSearch" type="search" autocomplete="off" placeholder="Name or form number" aria-describedby="hofCustomPackageSearchStatus"><button type="button" class="btn-secondary" id="hofCustomPackageClearSearch" hidden>Clear document search</button><details id="hofCustomPackageSelected" hidden><summary>Selected documents</summary><ul class="hof-custom-package-selected-list"></ul></details></div><p id="hofCustomPackageSearchStatus" class="hof-custom-package-search-status" role="status" aria-live="polite" hidden></p><div id="hofCustomPackageChoices" class="hof-agreement-grid hof-custom-package-scroll"></div><p id="hofCustomPackageStatus" class="hof-iabs-status" role="status" aria-live="polite"></p><div class="hof-agreement-footer"><button type="button" class="btn-secondary" id="hofCustomPackageCancel">Close</button><button type="button" class="btn-primary" id="hofCustomPackageContinue" disabled>Review selection</button></div></div>';
    document.body.appendChild(modal);
    const dialog = modal.querySelector('[role="dialog"]');
    const choices = modal.querySelector('#hofCustomPackageChoices');
    const searchWrap = modal.querySelector('#hofCustomPackageSearchWrap');
    const searchInput = modal.querySelector('#hofCustomPackageSearch');
    const clearSearch = modal.querySelector('#hofCustomPackageClearSearch');
    const selectedSummary = modal.querySelector('#hofCustomPackageSelected');
    const selectedList = selectedSummary.querySelector('ul');
    const searchStatus = modal.querySelector('#hofCustomPackageSearchStatus');
    const intro = modal.querySelector('#hofCustomPackageIntro');
    const status = modal.querySelector('#hofCustomPackageStatus');
    const titleElement = modal.querySelector('#hofCustomPackageTitle');
    const setStepTitle = value => { if (titleElement) titleElement.textContent = value; };
    const savedDrafts = modal.querySelector('#hofCustomPackageSaved');
    const continueButton = modal.querySelector('#hofCustomPackageContinue');
    let items = [];
    let maxSignableDocuments = null;
    let iabsProfileStatus = 'unavailable';
    let existingIabsSelection = false;
    let selectedForms = [];
    let savedDocumentCodes = null;
    const documentsChanged = codes => savedDocumentCodes &&
      (codes.length !== savedDocumentCodes.length || codes.some(code => !savedDocumentCodes.includes(code)));
    let packageId = savedId;
    let packageVersion = null;
    let savedClientInfo = null;
    let editingParties = null;
    let packageStatus = 'draft';
    let packageSignwellStatus = null;
    let packageDeliveryTracked = false;
    let packageCreationPending = false;
    let stage = 'loading';
    let selectionRevision = 0;
    let pendingCreateAttempt = null;
    let savingDraft = false;
    let saveConflict = false;
    const renderSaveConflict = () => showPackageDraftSaveConflict(choices, async button => {
      if (button.disabled) return;
      const startedWithFocus = document.activeElement === button;
      const contacts = choices.querySelector('.hof-custom-package-clients');
      contacts.disabled = true;
      button.disabled = true;
      button.textContent = 'Reloading saved package…';
      try {
        const result = await readPackageData('get_agent_document_package_draft', { packageId });
        if (!button.isConnected) return;
        const draft = result.draft;
        if (draft?.id !== packageId || !Number.isInteger(draft.version) || draft.version < packageVersion ||
            !Array.isArray(draft.documents) || !Array.isArray(draft.clientInfo?.parties) ||
            !restoreSavedDraft(draft)) throw new Error('The latest saved package is unavailable.');
        editingParties = null;
        saveConflict = false;
        const restoreFocus = startedWithFocus &&
          (document.activeElement === button || document.activeElement === document.body);
        showSavedSummary();
        if (restoreFocus) modal.querySelector('#hofCustomPackageCancel').focus({ preventScroll: true });
      } catch (_) {
        if (!button.isConnected) return;
        status.textContent = 'Couldn’t reload the saved package. Your edits are still here. Please try again.';
        button.disabled = false;
        button.textContent = 'Reload latest saved package';
        if (startedWithFocus && document.activeElement === document.body) button.focus({ preventScroll: true });
      } finally {
        contacts.disabled = false;
      }
    });

    function restoreSavedDraft(draft) {
      if (draft.transaction !== transaction) throw new Error('This draft belongs to a different transaction type.');
      const forms = draft.documents.map(code => signatureStatusOnly.has(draft.status) || draft.creationPending === true
        ? { name: code }
        : items.find(item => item.code === code));
      if (forms.some(item => !item)) return false;
      packageVersion = draft.version;
      savedClientInfo = draft.clientInfo;
      packageStatus = draft.status;
      packageSignwellStatus = draft.signwellStatus;
      packageDeliveryTracked = Boolean(draft.deliveryTracked);
      packageCreationPending = draft.creationPending === true;
      savedDocumentCodes = draft.documents;
      selectedForms = forms;
      return true;
    }
    const updatePackageSearch = () => {
      clearSearch.hidden = !searchInput.value;
      const result = filterPackageDocumentOptions(choices, searchInput.value);
      const selectedCount = choices.querySelectorAll('input[type="checkbox"]:checked').length;
      searchStatus.textContent = result.visible
        ? `Showing ${result.visible} of ${result.total} documents. ${selectedCount} selected; selections stay selected while you search.`
        : `No documents match that search. ${selectedCount} selected; selections stay selected while you search.`;
    };
    searchInput.addEventListener('input', updatePackageSearch);
    selectedList.addEventListener('click', event => {
      const remove = event.target.closest('button[data-remove-package-form]');
      if (!remove || stage !== 'selection') return;
      const checkbox = Array.from(choices.querySelectorAll('input[type="checkbox"]:checked'))
        .find(input => input.value === remove.dataset.removePackageForm);
      if (!checkbox) return;
      checkbox.click();
      const focusTarget = selectedSummary.hidden ? searchInput : selectedSummary.querySelector('summary');
      focusTarget.focus({ preventScroll: true });
    });
    clearSearch.addEventListener('click', () => {
      searchInput.value = '';
      searchInput.focus({ preventScroll: true });
      updatePackageSearch();
    });
    const close = () => {
      if (savingDraft) return;
      const parties = stage === 'details'
        ? readCustomPackageParties(choices.querySelectorAll('.hof-custom-package-party'))
        : editingParties;
      const saved = savedClientInfo?.parties || [{ name: '', email: '' }];
      const changed = parties && (parties.length !== saved.length ||
        parties.some((party, index) => party.name.trim() !== String(saved[index]?.name || '').trim() ||
          party.email.trim() !== String(saved[index]?.email || '').trim()));
      const changedDocuments = stage === 'selection'
        ? documentsChanged(Array.from(choices.querySelectorAll('input[type="checkbox"]:checked'), input => input.value))
        : stage === 'details' && documentsChanged(selectedForms.map(item => item.code));
      if ((changed || changedDocuments) &&
          !root.confirm('Close this package and discard your unsaved changes?')) return;
      modal.remove();
      customPackageReturnFocus = null;
      if (returnFocus?.isConnected) returnFocus.focus({ preventScroll: true });
    };
    modal.querySelector('#hofCustomPackageCancel').onclick = close;
    modal.addEventListener('click', event => { if (event.target === modal) close(); });
    dialog.focus({ preventScroll: true });
    bindModalKeyboard(dialog, close);

    function readCustomPackageParties(fields) {
      return Array.from(fields, field => ({
        name: field.querySelector('[name="clientName"]').value,
        email: field.querySelector('[name="clientEmail"]').value,
      }));
    }

    function showDetails() {
      stage = 'details';
      savedDrafts.style.display = 'none';
      choices.onchange = null;
      searchWrap.hidden = true;
      searchStatus.hidden = true;

      setStepTitle('Add client details');
      intro.textContent = 'Enter the client contacts. Next, prepare forms and review each signer. Nothing is sent until you confirm.';
      const parties = editingParties || savedClientInfo?.parties || [{ name: '', email: '' }];
      const iabsNote = selectedForms.some(item => item.code === 'IABS')
        ? '<p>Your saved IABS will be added as information-only pages. It will not have signature fields.</p>' : '';
      choices.innerHTML = `<div class="hof-agreement-wide"><strong>${selectedForms.length} document${selectedForms.length === 1 ? '' : 's'} selected</strong><p>We’ll save your document choices and client contacts together. Prepare each signable form in its existing workflow, then review the signers and send the prepared forms together in one signature request.</p>${iabsNote}<ol class="hof-custom-package-selected-list">${selectedForms.map(item => `<li>${esc(item.name)}</li>`).join('')}</ol></div><fieldset class="hof-agreement-wide hof-custom-package-clients"><legend>Client contact details</legend><p>Enter the people who will sign client documents. You can add a second client.</p><div id="hofCustomPackageParties"></div><button type="button" class="btn-secondary" id="hofCustomPackageAddClient">Add another client</button></fieldset>`;
      const partiesEl = choices.querySelector('#hofCustomPackageParties');
      const addClient = choices.querySelector('#hofCustomPackageAddClient');
      const readParties = () => readCustomPackageParties(partiesEl.querySelectorAll('.hof-custom-package-party'));
      const renderParties = current => {
        partiesEl.innerHTML = current.map((party, index) => `<fieldset class="hof-custom-package-party"><legend>Client ${index + 1}</legend><label>Full name<input type="text" name="clientName" maxlength="180" autocomplete="name" required value="${esc(party.name || '')}"></label><label>Email for signatures<input type="email" name="clientEmail" maxlength="254" autocomplete="email" required value="${esc(party.email || '')}"></label>${index > 0 ? '<button type="button" class="btn-secondary" data-remove-client>Remove client</button>' : ''}</fieldset>`).join('');
        partiesEl.querySelectorAll('[data-remove-client]').forEach(button => button.addEventListener('click', () => {
          const index = Array.from(partiesEl.querySelectorAll('.hof-custom-package-party')).indexOf(button.closest('.hof-custom-package-party'));
          const current = readParties();
          current.splice(index, 1);
          renderParties(current);
          addClient.focus();
        }));
        addClient.disabled = current.length >= 2;
      };
      renderParties(parties);
      addClient.addEventListener('click', () => {
        const current = readParties();
        if (current.length >= 2) return;
        current.push({ name: '', email: '' });
        renderParties(current);
        partiesEl.querySelectorAll('input[name="clientName"]')[current.length - 1]?.focus();
      });
      continueButton.hidden = false; continueButton.disabled = false; continueButton.textContent = packageId ? 'Save changes and continue' : 'Save and continue';
      status.textContent = 'Saving creates a private draft only; no one is contacted.';
      modal.querySelector('#hofCustomPackageCancel').textContent = 'Back to documents';
      modal.querySelector('#hofCustomPackageCancel').onclick = () => {
        editingParties = readParties();
        renderSelection(selectedForms.map(item => item.code));
        searchInput.focus({ preventScroll: true });
      };
      const nextControl = saveConflict ? renderSaveConflict() : continueButton;
      continueButton.disabled = saveConflict;
      nextControl.focus();
    }

    async function showSavedSummary() {
      stage = 'saved';
      savedDrafts.style.display = 'none';
      searchWrap.hidden = true;
      searchStatus.hidden = true;
      if (packageCreationPending) {
        setStepTitle('Check saved signing attempt');
        intro.textContent = 'Your saved forms and client details are unchanged.';
        choices.onchange = null;
        showPackageCreationPending(choices, () => root.hofOpenCustomDocumentPackage(transaction, packageId, returnFocus));
        continueButton.hidden = true;
        modal.querySelector('#hofCustomPackageCancel').textContent = 'Close';
        modal.querySelector('#hofCustomPackageCancel').onclick = close;
        status.textContent = 'Checking saved status does not create another request or send invitations.';
        return;
      }
      const signatureFinished = signatureStatusOnly.has(packageStatus);
      const retryingFailedPackage = packageStatus === 'failed';
      const trackedRequestInProgress = packageDeliveryTracked && !signatureFinished;
      const readyForReviewPackage = packageStatus === 'ready_for_review';
      setStepTitle(signatureFinished ? 'Signature status' : retryingFailedPackage ? 'Resume package delivery' : trackedRequestInProgress ? 'Resume saved signing request' : readyForReviewPackage ? 'Review saved package' : 'Your saved package');
      intro.textContent = signatureFinished
        ? 'This package has been sent. You can check its saved signature status here.'
        : retryingFailedPackage
          ? 'The last delivery attempt needs attention. Review the saved forms and signer details, then try again.'
          : trackedRequestInProgress
            ? 'A signing request is already saved. Review the same forms and signer details to continue safely.'
            : readyForReviewPackage
              ? 'Review the saved forms and signer details before sending.'
              : 'Continue preparing the forms in this saved package.';
      choices.onchange = null;
      if (signatureFinished) {
        const statusLabel = packageStatusLabels[packageStatus] || 'Signature status';
        choices.innerHTML = `<div class="hof-agreement-wide"><strong>${statusLabel}</strong><p>${packageSignwellStatus ? `Signing status: ${esc(packageSignwellStatus)}.` : 'The package is being tracked with the signing service.'}</p><ol class="hof-custom-package-selected-list">${selectedForms.map(item => `<li>${esc(item.name)}</li>`).join('')}</ol><button type="button" class="btn-secondary" id="hofCustomPackageRefresh">Refresh signature status</button>${packageStatus === 'signed' ? '<button type="button" class="btn-secondary" id="hofCustomPackageDownload">Download signed PDF</button>' : ''}<p id="hofCustomPackageRefreshStatus" role="status" aria-live="polite"></p></div>`;
        choices.querySelector('#hofCustomPackageRefresh').addEventListener('click', async event => {
          const button = event.currentTarget;
          const startedWithFocus = document.activeElement === button;
          const shouldRestoreFocus = () => startedWithFocus &&
            (document.activeElement === button || document.activeElement === document.body);
          button.disabled = true; button.textContent = 'Refreshing…';
          try {
            const response = await fetch('/api/signwell-status', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` },
              body: JSON.stringify({ customDocumentPackageId: packageId }),
            });
            const latest = await response.json().catch(() => ({}));
            if (!button.isConnected) return;
            if (!response.ok) throw new Error(latest.error || 'Could not refresh the signature status.');
            if (latest.ok !== true || typeof latest.status !== 'string' || !latest.status.trim()) {
              throw new Error('Could not confirm the signature status.');
            }
            const nextStatus = customPackageStatusForSignWell(latest.status);
            if (!signatureStatusOnly.has(nextStatus)) {
              choices.querySelector('#hofCustomPackageRefreshStatus').textContent = 'This package has changed. Close and reopen it to see the current status.';
              return;
            }
            const restoreFocus = shouldRestoreFocus();
            packageStatus = nextStatus;
            packageSignwellStatus = latest.signwellStatusRaw || latest.status;
            packageDeliveryTracked = true;
            showSavedSummary();
            if (restoreFocus) choices.querySelector('#hofCustomPackageRefresh')?.focus({ preventScroll: true });
          } catch (error) {
            if (!button.isConnected) return;
            choices.querySelector('#hofCustomPackageRefreshStatus').textContent = safeError(error, 'We couldn’t refresh the signature status. Please try again.');
          } finally {
            if (button.isConnected) {
              button.disabled = false; button.textContent = 'Refresh signature status';
              if (shouldRestoreFocus()) button.focus({ preventScroll: true });
            }
          }
        });
        choices.querySelector('#hofCustomPackageDownload')?.addEventListener('click', async event => {
          const button = event.currentTarget;
          const originalText = button.textContent;
          const startedWithFocus = document.activeElement === button;
          const refreshStatus = choices.querySelector('#hofCustomPackageRefreshStatus');
          button.disabled = true; button.textContent = 'Preparing…';
          try {
            const response = await fetch('/api/signwell-status', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` },
              body: JSON.stringify({ customDocumentPackageId: packageId, action: 'download_completed_pdf' }),
            });
            if (!response.ok) {
              const result = await response.json().catch(() => ({}));
              throw new Error(result.error || 'Could not download the signed package.');
            }
            if (response.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/pdf') {
              throw new Error('Could not confirm the signed PDF.');
            }
            const pdf = await response.blob();
            if (await pdf.slice(0, 5).text() !== '%PDF-') throw new Error('Could not confirm the signed PDF.');
            if (!button.isConnected) return;
            const url = URL.createObjectURL(pdf);
            const link = document.createElement('a');
            link.href = url; link.download = 'HomeOfferFlow-completed-document-package.pdf';
            document.body.appendChild(link); link.click(); link.remove();
            root.setTimeout(() => URL.revokeObjectURL(url), 60_000);
            refreshStatus.textContent = 'Completed package downloaded. Review it before filing or sharing it.';
          } catch (error) {
            if (!button.isConnected) return;
            refreshStatus.textContent = safeError(error, 'We couldn’t download the signed package. Please try again.');
          } finally {
            if (button.isConnected) {
              button.disabled = false; button.textContent = originalText;
              if (startedWithFocus && document.activeElement === document.body) button.focus({ preventScroll: true });
            }
          }
        });
        continueButton.hidden = true;
        modal.querySelector('#hofCustomPackageCancel').textContent = 'Close';
        modal.querySelector('#hofCustomPackageCancel').onclick = close;
        status.textContent = 'Your package and its signing status are saved to your account.';
        return;
      }
      const prefillNotice = selectedForms.some(item => prefillableFormCodes.has(item.code))
        ? ' Client names from this package prefill compatible forms; review them and complete the remaining details.'
        : '';
      const includesIabs = selectedForms.some(item => item.code === 'IABS');
      const draftEditActions = packageId && packageStatus === 'draft' && !packageDeliveryTracked
        ? '<div class="hof-custom-package-form-list"><button type="button" class="btn-secondary" id="hofCustomPackageEditDocuments">Edit selected documents</button><button type="button" class="btn-secondary" id="hofCustomPackageEditClientDetails">Edit client details</button></div>'
        : '';
      const iabsNote = includesIabs
        ? '<p>Your saved IABS is included once as information-only pages. It has no signature fields.</p>' : '';
      const preparedHint = includesIabs
        ? 'Choose saved, unsent forms covering every selected document. Your saved IABS is included once.'
        : 'Choose saved, unsent forms covering every selected document to review and send together.';
      const prepareForms = selectedForms.map((item, index) => ({ item, index })).filter(({ item }) => item.code !== 'IABS');
      const packageSummary = retryingFailedPackage
        ? '<strong>Delivery needs attention</strong><p>Your saved forms and client details are still here. Review them and try again when ready. The signing service checks for an existing request before a retry.</p>'
        : trackedRequestInProgress
          ? '<strong>Signing request saved</strong><p>Review the existing forms and signer details. The signing service checks the saved request before continuing delivery.</p>'
          : readyForReviewPackage
            ? '<strong>Ready for review</strong><p>Your selected forms and client contact details are saved. Review the signer details before sending.</p>'
            : '<strong>Package draft saved</strong><p>Your selected forms and client contact details are saved to your account.' + prefillNotice + ' Nothing has been sent for signature.</p>';
      const prepareActions = packageDeliveryTracked
        ? '<p>The existing signing request is saved. Review these same forms before retrying.</p>'
        : `<div class="hof-custom-package-form-list">${prepareForms.map(({ item, index }) => `<button type="button" class="btn-secondary" data-prepare-index="${index}">Prepare ${esc(item.name)}</button>`).join('')}</div>`;
      choices.innerHTML = `<div class="hof-agreement-wide">${packageSummary}${iabsNote}<ol class="hof-custom-package-selected-list">${selectedForms.map(item => `<li>${esc(item.name)}</li>`).join('')}</ol>${draftEditActions}</div>${prepareActions}<section class="hof-agreement-wide" id="hofCustomPackagePrepared"><strong>Prepared forms for this client</strong><p>${preparedHint} Checking does not send anything.</p><div id="hofCustomPackageCandidates" class="hof-custom-package-form-list" aria-live="polite">Loading your saved forms…</div><button type="button" class="btn-primary" id="hofCustomPackageCheck" disabled>Check selected forms</button><button type="button" class="btn-secondary" id="hofCustomPackagePreview" hidden>Review signer details</button><p id="hofCustomPackageCheckStatus" role="status" aria-live="polite"></p><div id="hofCustomPackagePreviewDetails" hidden></div></section>`;
      choices.querySelectorAll('[data-prepare-index]').forEach(button => button.addEventListener('click', () => openForm(modal, transaction, selectedForms[Number(button.dataset.prepareIndex)], savedClientInfo, packageId)));
      choices.querySelector('#hofCustomPackageEditDocuments')?.addEventListener('click', () => {
        renderSelection(selectedForms.map(item => item.code));
        searchInput.focus({ preventScroll: true });
      });
      choices.querySelector('#hofCustomPackageEditClientDetails')?.addEventListener('click', () => {
        showDetails();
        choices.querySelector('[name="clientName"]')?.focus();
      });
      const candidatesEl = choices.querySelector('#hofCustomPackageCandidates');
      const checkButton = choices.querySelector('#hofCustomPackageCheck');
      const previewButton = choices.querySelector('#hofCustomPackagePreview');
      const checkStatus = choices.querySelector('#hofCustomPackageCheckStatus');
      const previewDetails = choices.querySelector('#hofCustomPackagePreviewDetails');
      const sendButton = document.createElement('button');
      sendButton.type = 'button'; sendButton.className = 'btn-primary';
      sendButton.id = 'hofCustomPackageSend'; sendButton.textContent = 'Send to these signers';
      sendButton.hidden = true; sendButton.disabled = true;
      previewDetails.after(sendButton);
      let candidates = [];
      let validated = false;
      let selectedAgreementIds = [];
      let selectedDisclosureIds = [];
      const selectedSourceRequest = () => ({ packageId, agreementIds: selectedAgreementIds,
        ...(selectedDisclosureIds.length ? { disclosureIds: selectedDisclosureIds } : {}) });
      let confirmedPackageFingerprint = null;
      let preparedSelectionRevision = 0;
      const reviewIsCurrent = revision => candidatesEl.isConnected && revision === preparedSelectionRevision;
      const updateCheck = () => {
        const checked = Array.from(candidatesEl.querySelectorAll('input[type="checkbox"]:checked'));
        const allCodes = checked.flatMap(input => preparedCandidateCodes(candidates[Number(input.dataset.candidateIndex)]));
        const chosenCodes = new Set(allCodes);
        const missing = prepareForms.filter(({ item }) => !chosenCodes.has(item.code));
        const complete = prepareForms.length > 0 && missing.length === 0
          && allCodes.filter(code => code !== 'IABS').length === prepareForms.length
          && chosenCodes.size === allCodes.length;
        checkButton.disabled = !complete || checked.length > 8 || validated;
        checkButton.textContent = validated ? 'Forms checked' : checked.length > 8 ? 'Choose up to 8 forms' : 'Check selected forms';
        if (missing.length) {
          checkStatus.textContent = `Still needed: ${missing.map(({ item }) => item.name).join('; ')}. Prepare and choose each form, or edit the document selection.`;
        }
        previewButton.hidden = !validated;
      };
      const loadPreparedForms = async retryButton => {
        try {
          const drafts = await fetchPreparedPackageDrafts(packageId, selectedForms.some(item => item.code === 'TREC-55-1'));
          if (!candidatesEl.isConnected) return;
          const restoreFocus = retryButton && document.activeElement === retryButton;
          const desiredCodes = new Set(selectedForms.map(item => item.code));
          const expectedNames = (savedClientInfo?.parties || []).map(party => String(party.name || '').trim());
          candidates = drafts.filter(item => desiredCodes.has(item.formCode));
          candidatesEl.innerHTML = candidates.length ? candidates.map((item, index) => {
            const readyForThisClient = JSON.stringify(item.clientNames || []) === JSON.stringify(expectedNames);
            const addressMatches = item.sourceKind !== 'seller_disclosure' || !savedClientInfo?.propertyAddress
              || String(item.propertyAddress || '').trim().replace(/\s+/g, ' ').toLowerCase()
                === String(savedClientInfo.propertyAddress).trim().replace(/\s+/g, ' ').toLowerCase();
            const fitsSelection = preparedCandidateCodes(item).every(code => desiredCodes.has(code));
            const form = selectedForms.find(selected => selected.code === item.formCode);
            const included = preparedCandidateCodes(item).filter(code => code !== item.formCode);
            const inclusionHint = included.length ? ` · Includes ${included.join(', ')}` : '';
            const propertyHint = item.sourceKind === 'seller_disclosure' ? ' · ' + String(item.propertyAddress || '') : '';
            const availability = preparedPackageSigningAvailability(item);
            const hint = !availability.enabled ? availability.note
              : !readyForThisClient ? 'Client names differ from this package'
              : !addressMatches ? 'Property differs from this package'
              : !fitsSelection ? 'Includes documents outside this package selection'
              : `${(availability.note || item.status)} · ${expectedNames.join(' & ')}${inclusionHint}`;
            return `<label class="hof-custom-package-option"><input type="checkbox" data-candidate-index="${index}" ${availability.enabled && readyForThisClient && addressMatches && fitsSelection ? '' : 'disabled'}><span><strong>${esc(form?.name || item.formCode)}</strong><small>${esc(hint + propertyHint + preparedFormUpdatedLabel(item.updatedAt))}</small></span></label>`;
          }).join('') : '<p>No saved forms match this package selection yet. Prepare a form above, save it, then return here.</p>';
          candidatesEl.querySelectorAll('input[type="checkbox"]').forEach(input => input.addEventListener('change', () => {
            if (input.checked) {
              const chosen = candidates[Number(input.dataset.candidateIndex)];
              candidatesEl.querySelectorAll('input[type="checkbox"]:checked').forEach(other => {
                const otherItem = candidates[Number(other.dataset.candidateIndex)];
                if (other !== input && preparedCandidateCodes(otherItem).some(code => preparedCandidateCodes(chosen).includes(code))) other.checked = false;
              });
            }
            if (input.checked && candidatesEl.querySelectorAll('input[type="checkbox"]:checked').length > 8) input.checked = false;
            preparedSelectionRevision += 1;
            validated = false; selectedAgreementIds = []; selectedDisclosureIds = []; confirmedPackageFingerprint = null; previewDetails.hidden = true;
            previewButton.disabled = false; previewButton.textContent = 'Review signer details';
            sendButton.hidden = true; sendButton.disabled = true;
            previewDetails.innerHTML = ''; checkStatus.textContent = ''; updateCheck();
          }));
          updateCheck();
          if (restoreFocus) {
            const firstAvailable = candidatesEl.querySelector('input[type="checkbox"]:enabled');
            if (!firstAvailable) candidatesEl.tabIndex = -1;
            (firstAvailable || candidatesEl).focus({ preventScroll: true });
          }
        } catch (error) {
          if (!candidatesEl.isConnected) return;
          const restoreFocus = retryButton && document.activeElement === retryButton;
          const recovery = showPreparedPackageFormsLoadError(
            candidatesEl,
            safeError(error, 'Saved forms could not be loaded. Your package and drafts have not changed.'),
            async button => {
              if (button.getAttribute('aria-disabled') === 'true') return;
              button.setAttribute('aria-disabled', 'true');
              button.textContent = 'Loading saved forms…';
              await loadPreparedForms(button);
            },
          );
          if (restoreFocus) recovery.focus({ preventScroll: true });
        }
      };
      await loadPreparedForms();
      checkButton.addEventListener('click', async () => {
        if (checkButton.disabled) return;
        const revision = preparedSelectionRevision;
        const startedWithFocus = document.activeElement === checkButton;
        const selectedCandidates = Array.from(candidatesEl.querySelectorAll('input[type="checkbox"]:checked'))
          .map(input => candidates[Number(input.dataset.candidateIndex)]).filter(Boolean);
        const agreementIds = selectedCandidates.filter(item => item.sourceKind !== 'seller_disclosure').map(item => item.id);
        const disclosureIds = selectedCandidates.filter(item => item.sourceKind === 'seller_disclosure').map(item => item.id);
        checkButton.disabled = true; checkButton.textContent = 'Checking…';
        checkStatus.textContent = 'Checking ownership, client names, transaction roles, and brokerage…';
        try {
          const result = await readPackageData('validate_agent_document_package_agreements', { packageId, agreementIds, ...(disclosureIds.length ? { disclosureIds } : {}) });
          if (!reviewIsCurrent(revision)) return;
          const confirmation = result.package;
          const confirmedIds = new Set(Array.isArray(confirmation?.agreements)
            ? confirmation.agreements.map(item => (item?.sourceKind || 'agreement') + ':' + item?.id) : []);
          if (confirmation?.packageId !== packageId || confirmation?.compatible !== true ||
              confirmation.agreements?.length !== selectedCandidates.length || confirmedIds.size !== selectedCandidates.length ||
              !selectedCandidates.every(item => confirmedIds.has((item.sourceKind || 'agreement') + ':' + item.id))) {
            throw new Error('Could not confirm the checked forms.');
          }
          selectedAgreementIds = agreementIds;
          selectedDisclosureIds = disclosureIds;
          const count = selectedCandidates.length;
          checkStatus.textContent = `${count} saved ${count === 1 ? 'form is' : 'forms are'} compatible for this client. Review the signer details before sending.`;
          validated = true;
        } catch (error) {
          if (!reviewIsCurrent(revision)) return;
          checkStatus.textContent = error?.name === 'AbortError'
            ? 'Checking saved forms took too long. Your forms are still selected. Please try again.'
            : safeError(error, 'These saved forms could not be grouped. Review the selected client and transaction details, then try again.');
        }
        updateCheck();
        if (!validated && startedWithFocus && document.activeElement === document.body) checkButton.focus({ preventScroll: true });
      });
      previewButton.addEventListener('click', async () => {
        if (!validated || !(selectedAgreementIds.length + selectedDisclosureIds.length) || previewButton.disabled) return;
        const revision = preparedSelectionRevision;
        const startedWithFocus = document.activeElement === previewButton;
        previewDetails.hidden = true;
        previewDetails.replaceChildren();
        confirmedPackageFingerprint = null;
        sendButton.hidden = true;
        sendButton.disabled = true;
        previewButton.disabled = true; previewButton.textContent = 'Preparing review…';
        checkStatus.textContent = 'Rechecking the approved source files and preparing their signer details…';
        try {
          const result = await readPackageData('preview_agent_document_package_signing', {
            ...selectedSourceRequest(),
          });
          if (!reviewIsCurrent(revision)) return;
          const preview = result.preview;
          if (preview?.packageId !== packageId || !Array.isArray(preview.documents) || !preview.documents.length ||
              !Array.isArray(preview.recipients) || !preview.recipients.length ||
              typeof preview.combinedSigningAvailable !== 'boolean' ||
              !/^[0-9a-f]{64}$/.test(preview.packageFingerprint || '')) {
            throw new Error('The signer review response was incomplete.');
          }
          const selectedDocumentLabel = preview.documents.length === 1 ? 'selected document' : 'selected documents';
          const sendingNote = preview.combinedSigningAvailable
            ? `<p>Clicking send will email one signature request with the ${selectedDocumentLabel} to everyone listed below at the same time.</p>`
            : '<p>Signature sending is not enabled right now. Your package remains saved for review.</p>';
          const infoNote = (preview.informationDocuments || []).includes('IABS')
            ? '<p>Your saved IABS is included once as information-only pages. It has no signature fields.</p>' : '';
          previewDetails.innerHTML = `<strong>Signer review</strong><ul>${preview.documents.map(item => `<li>${preparedCandidateCodes(item).filter(code => code !== 'IABS').map(code => esc(selectedForms.find(form => form.code === code)?.name || code)).join(' + ')} · ${item.fieldCount} signing fields${listingPackageReview(item)}</li>`).join('')}</ul>${infoNote}${sendingNote}<ul>${preview.recipients.map(item => `<li>${esc(item.name)} · ${esc(item.email)}</li>`).join('')}</ul><p>Saved packets keep their included documents together. Each file uses its current approved sources.</p>`;
          confirmedPackageFingerprint = preview.packageFingerprint;
          previewDetails.hidden = false;
          sendButton.hidden = !preview.combinedSigningAvailable; sendButton.disabled = !preview.combinedSigningAvailable;
          checkStatus.textContent = preview.combinedSigningAvailable
            ? 'Review the selected documents and signer email addresses, then send when ready.'
            : 'Signer details are ready. Sending is currently disabled.';
        } catch (error) {
          if (!reviewIsCurrent(revision)) return;
          checkStatus.textContent = error?.name === 'AbortError'
            ? 'Signer review took too long. Your checked forms are still selected. Please try again.'
            : safeError(error, 'We couldn’t prepare this review. Confirm the saved forms and signer details, then try again.');
          previewButton.disabled = false;
          if (startedWithFocus && document.activeElement === document.body) previewButton.focus({ preventScroll: true });
        }
        previewButton.disabled = false; previewButton.textContent = 'Review signer details';
      });
      sendButton.addEventListener('click', async () => {
        if (!validated || !(selectedAgreementIds.length + selectedDisclosureIds.length) || !confirmedPackageFingerprint || sendButton.disabled) return;
        sendButton.disabled = true; sendButton.textContent = 'Sending…';
        const reviewControls = [...choices.querySelectorAll('button:enabled, input:enabled')];
        reviewControls.forEach(control => { control.disabled = true; });
        checkStatus.textContent = 'Sending the combined package and confirming its delivery status…';
        try {
          const result = await api('send_agent_document_package', { ...selectedSourceRequest(), confirmedPackageFingerprint });
          if (!candidatesEl.isConnected) return;
          packageStatus = result.package.status; packageSignwellStatus = result.package.signwellStatus;
          checkStatus.textContent = result.package.message;
          showSavedSummary();
        } catch (error) {
          if (!candidatesEl.isConnected) return;
          confirmedPackageFingerprint = null;
          setStepTitle('Check saved signing attempt');
          const check = showPackageCreationPending(choices, () => root.hofOpenCustomDocumentPackage(transaction, packageId, returnFocus));
          status.textContent = 'Delivery is unconfirmed. Check the existing attempt before reviewing or sending again.';
          if (document.activeElement === document.body) check.focus({ preventScroll: true });
        } finally {
          reviewControls.forEach(control => { control.disabled = false; });
        }
      });
      continueButton.hidden = true;
      modal.querySelector('#hofCustomPackageCancel').textContent = 'Close';
      modal.querySelector('#hofCustomPackageCancel').onclick = close;
      status.textContent = retryingFailedPackage ? 'Saved package ready to review.' : 'Saved to your drafts.';
    }

    async function saveDraft() {
      const fields = Array.from(choices.querySelectorAll('.hof-custom-package-party'));
      const parties = readCustomPackageParties(fields);
      const validation = validateCustomPackageClientParties(parties);
      if (!validation.valid) {
        status.textContent = validation.message;
        const fieldset = fields[validation.index];
        const input = fieldset?.querySelector(`[name="${validation.field}"]`);
        input?.focus();
        input?.reportValidity?.();
        return;
      }
      const payload = {
        transaction, documents: selectedForms.map(item => item.code),
        clientInfo: { parties, propertyAddress: '' },
      };
      if (packageId) {
        payload.packageId = packageId; payload.version = packageVersion;
      } else {
        pendingCreateAttempt = customPackageCreateAttempt(payload, pendingCreateAttempt);
        if (pendingCreateAttempt.id) payload.clientRequestId = pendingCreateAttempt.id;
      }
      const contacts = choices.querySelector('.hof-custom-package-clients');
      const backButton = modal.querySelector('#hofCustomPackageCancel');
      const controller = new AbortController();
      const timeout = root.setTimeout(() => controller.abort(), 45000);
      savingDraft = true;
      savedDrafts.inert = true;
      contacts.disabled = true;
      backButton.disabled = true;
      continueButton.disabled = true; continueButton.textContent = 'Saving…';
      status.textContent = 'Saving your private package draft…';
      dialog.focus({ preventScroll: true });
      try {
        const result = await api('save_agent_document_package_draft', payload, controller.signal);
        if (!modal.isConnected) return;
        const draft = result.draft;
        if (draft?.saved !== true || typeof draft.id !== 'string' || !draft.id.trim() ||
            (packageId && draft.id !== packageId) || !Number.isInteger(draft.version) || draft.version < 1 ||
            draft.transaction !== transaction || !Array.isArray(draft.clientInfo?.parties) ||
            !Array.isArray(draft.documents) || draft.documents.length !== payload.documents.length ||
            !payload.documents.every((code, index) => draft.documents[index] === code)) {
          throw new Error('Could not confirm the package save.');
        }
        packageId = draft.id; packageVersion = draft.version;
        savedClientInfo = draft.clientInfo;
        savedDocumentCodes = draft.documents;
        editingParties = null;
        packageStatus = draft.status || 'draft';
        packageSignwellStatus = draft.signwellStatus || null;
        packageDeliveryTracked = Boolean(draft.deliveryTracked);
        packageCreationPending = draft.creationPending === true;
        pendingCreateAttempt = null;
        root.hofCustomDocumentPackageSelection = { transaction, documents: draft.documents };
        showSavedSummary();
      } catch (error) {
        if (!modal.isConnected) return;
        let recoveryControl = continueButton;
        if (error?.status === 409 && packageId) {
          saveConflict = true;
          status.textContent = 'The saved package changed or is no longer editable. Your entries are still on this screen.';
          recoveryControl = renderSaveConflict();
        } else if (error?.status === 409) {
          status.textContent = 'This save attempt is already attached to a package with different details. Reopen that saved package before starting another save.';
        } else {
          status.textContent = safeError(error, 'We couldn’t confirm the save. Your answers are still on this screen. Please try again.');
        }
        continueButton.disabled = saveConflict; continueButton.textContent = packageId ? 'Save changes and continue' : 'Save and continue';
        if (document.activeElement === dialog || document.activeElement === document.body) recoveryControl.focus({ preventScroll: true });
      } finally {
        root.clearTimeout(timeout);
        savingDraft = false;
        savedDrafts.inert = false;
        contacts.disabled = false;
        backButton.disabled = false;
      }
    }

    function renderSelection(preselected = []) {
      selectionRevision += 1;
      stage = 'selection';
      searchWrap.hidden = false;
      searchStatus.hidden = false;
      existingIabsSelection = preselected.includes('IABS');
      setStepTitle('Choose the documents you need');
      intro.textContent = 'The full HomeOfferFlow document library is shown. Select documents for this package, or open a separate workflow below.';
      const selectedCodes = new Set(preselected);
      choices.innerHTML = groups.map(([key, label]) => {
        const members = items.filter(item => item.group === key);
        if (!members.length) return '';
        return `<fieldset class="hof-agreement-wide hof-custom-package-group"><legend>${esc(label)}</legend>${members.map(item => {
          const selected = preselected.includes(item.code);
          const eligibility = packageDocumentEligibility(item, transaction, iabsProfileStatus, selectedCodes);
          const details = eligibility.details;
          const searchText = `${item.code} ${item.name} ${label} ${details}`.toLowerCase();
          return `<div data-package-document-option data-package-search="${esc(searchText)}"><label class="hof-custom-package-option"><input type="checkbox" value="${esc(item.code)}" data-package-base-enabled="${eligibility.baseEnabled}" data-package-requires="${esc((item.requires || []).join(','))}" data-package-name="${esc(item.name)}" data-package-group-label="${esc(label)}" ${eligibility.enabled ? '' : 'disabled'} ${eligibility.enabled && selected ? 'checked' : ''}><span><strong>${esc(item.name)}</strong><small data-package-document-detail>${esc(details)}</small></span></label>${eligibility.fitsTransaction && item.package_mode === 'separate_only' ? `<button type="button" class="btn-secondary" data-package-separate-code="${esc(item.code)}" aria-label="Open ${esc(item.name)} separately">Open separately</button>` : ''}</div>`;
        }).join('')}</fieldset>`;
      }).join('');
      choices.querySelectorAll('[data-package-separate-code]').forEach(button => button.addEventListener('click', () => {
        const item = items.find(document => document.code === button.dataset.packageSeparateCode);
        root.hofCustomDocumentPackageSelection = { transaction,
          documents: Array.from(choices.querySelectorAll('input[type="checkbox"]:checked')).map(input => input.value) };
        if (item?.package_mode === 'separate_only') openForm(modal, transaction, item, null, null);
      }));
      let buyerStarter;
      if (['buyer', 'seller', 'landlord'].includes(transaction) && !savedId && !preselected.length) {
        const notice = items.find(item => item.code === 'TXR-1506');
        const canSelect = item => packageDocumentEligibility(item, transaction, iabsProfileStatus).enabled;
        const representationForms = items.filter(item =>
          (transaction === 'buyer' ? ['TXR-1501', 'TXR-1507'] : transaction === 'seller' ? ['TXR-1101'] : ['TXR-1102']).includes(item.code) && canSelect(item));
        if (canSelect(notice) && representationForms.length) {
          const starter = buyerStarter = document.createElement('fieldset');
          starter.className = 'hof-agreement-wide';
          starter.innerHTML = `<legend>Start a ${transaction === 'buyer' ? 'buyer representation' : transaction === 'seller' ? 'seller listing' : 'lease listing'} package</legend><p>We’ll select the agreement, consumer notice, and your saved IABS if available. Review the documents and complete the agreement terms.</p>`;
          for (const form of representationForms) {
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'btn-secondary';
            button.textContent = form.code === 'TXR-1507' ? 'Start with short form' : form.code === 'TXR-1501' ? 'Start with long form' : transaction === 'seller' ? 'Start seller packet' : 'Start lease listing packet';
            button.addEventListener('click', () => {
              const codes = [form.code, notice.code];
              const iabs = items.find(item => item.code === 'IABS');
              if (canSelect(iabs)) codes.push(iabs.code);
              renderSelection(codes);
              continueButton.focus();
              status.textContent = codes.includes('IABS')
                ? 'Agreement, consumer notice, and saved IABS selected. Review your choices below.'
                : 'Agreement and consumer notice selected. Your saved IABS is unavailable. Review your choices below.';
            });
            starter.appendChild(button);
          }
          choices.prepend(starter);
        }
      }
      if (iabsProfileStatus === 'needs_setup' && items.some(item => item.code === 'IABS'
          && Array.isArray(item.transactions) && item.transactions.includes(transaction))) {
        showIabsProfileSetup(choices, close);
      } else if (iabsProfileStatus === 'unavailable' && items.some(item => item.code === 'IABS'
          && Array.isArray(item.transactions) && item.transactions.includes(transaction))) {
        showIabsProfileRetry(choices, async () => {
          try {
            const result = await api('get_agent_document_package_catalog');
            if (!modal.isConnected || stage !== 'selection') return true;
            const selected = Array.from(choices.querySelectorAll('input[type="checkbox"]:checked'))
              .map(input => input.value);
            iabsProfileStatus = result.catalog.profileDocuments?.IABS?.status || 'unavailable';
            renderSelection(selected);
            status.textContent = iabsProfileStatus === 'available'
              ? 'Your saved IABS is ready to add. Your other document choices are still selected.'
              : iabsProfileStatus === 'needs_setup'
                ? 'No saved IABS was found. Your other document choices are still selected.'
                : 'The IABS check is still unavailable. Your document choices are still selected; try again in a moment.';
            focusIabsAfterStatusRefresh(choices, iabsProfileStatus, continueButton);
            return true;
          } catch (_) {
            status.textContent = 'The IABS check is still unavailable. Your document choices are still selected; try again in a moment.';
            return false;
          }
        });
      }
      const refreshSelectionAvailability = () => {
        const inputs = Array.from(choices.querySelectorAll('input[type="checkbox"]'));
        const checked = new Set(inputs.filter(input => input.checked).map(input => input.value));
        const removed = [];
        inputs.forEach(input => {
          const required = (input.dataset.packageRequires || '').split(',').filter(Boolean);
          const missing = required.filter(code => !checked.has(code));
          const baseEnabled = input.dataset.packageBaseEnabled === 'true';
          input.disabled = !baseEnabled || missing.length > 0;
          if (input.disabled && input.checked) {
            input.checked = false;
            if (missing.length) removed.push(input.dataset.packageName || input.value);
          }
          const detail = input.closest('label')?.querySelector('[data-package-document-detail]');
          const baseDetail = detail?.dataset.packageBaseDetail || detail?.textContent || '';
          const currentDetail = baseEnabled && missing.length
            ? `Requires ${missing.join(', ')} in the same package`
            : baseDetail;
          if (detail) detail.textContent = currentDetail;
          const option = input.closest('[data-package-document-option]');
          if (option) option.dataset.packageSearch = `${input.value} ${input.dataset.packageName || ''} ${input.dataset.packageGroupLabel || ''} ${currentDetail}`.toLowerCase();
        });
        if (removed.length) {
          status.textContent = `${removed.join(', ')} ${removed.length === 1 ? 'was' : 'were'} removed because a required document is no longer selected.`;
        }
      };
      choices.querySelectorAll('[data-package-document-detail]').forEach(detail => {
        detail.dataset.packageBaseDetail = detail.textContent;
      });
      const updateCount = () => {
        refreshSelectionAvailability();
        const selected = Array.from(choices.querySelectorAll('input[type="checkbox"]:checked'));
        savedDrafts.style.display = editingParties || documentsChanged(selected.map(input => input.value)) ? 'none' : '';
        const count = selected.length;
        if (buyerStarter) buyerStarter.hidden = count > 0;
        selectedSummary.hidden = count === 0;
        selectedList.innerHTML = selected.map(input => {
          const name = esc(input.dataset.packageName || input.value);
          return `<li>${name} <button type="button" class="btn-secondary" data-remove-package-form="${esc(input.value)}" aria-label="Remove ${name}">Remove</button></li>`;
        }).join('');
        const signableCount = selected.filter(input => input.value !== 'IABS').length;
        const overLimit = maxSignableDocuments !== null && signableCount > maxSignableDocuments;
        continueButton.disabled = signableCount === 0 || overLimit; continueButton.hidden = false;
        if (overLimit) {
          status.textContent = `You selected ${signableCount} forms for signature. Choose up to ${maxSignableDocuments}. IABS does not count toward this limit.`;
        } else if (count && !signableCount) {
          status.textContent = 'Add at least one form for signature to include your IABS.';
        }
        continueButton.textContent = count ? `Review ${count} selection${count === 1 ? '' : 's'}` : 'Review selection';
        updatePackageSearch();
      };
      choices.onchange = event => {
        selectionRevision += 1;
        status.textContent = '';
        if (event.target.matches('input[type="checkbox"]') && event.target.value === 'IABS') {
          if (event.target.checked && iabsProfileStatus !== 'available' && !existingIabsSelection) {
            event.target.checked = false;
            status.textContent = 'Save your brokerage-approved IABS under My IABS before including it.';
            updateCount();
            return;
          }
          if (!event.target.checked && iabsProfileStatus !== 'available') existingIabsSelection = false;
        }
        if (event.target.matches('input[type="checkbox"]') && event.target.checked
          && ['TXR-1501', 'TXR-1507'].includes(event.target.value)) {
          choices.querySelectorAll('input[type="checkbox"]').forEach(input => {
            if (input !== event.target && ['TXR-1501', 'TXR-1507'].includes(input.value)) input.checked = false;
          });
        }
        updateCount();
      };
      status.textContent = 'All library forms remain visible. Only released forms that fit this transaction can be selected.';
      updateCount();
      modal.querySelector('#hofCustomPackageCancel').textContent = 'Close';
      modal.querySelector('#hofCustomPackageCancel').onclick = close;
    }

    continueButton.addEventListener('click', async () => {
      if (continueButton.disabled) return;
      if (stage === 'details') { await saveDraft(); return; }
      const selectedCodes = Array.from(choices.querySelectorAll('input[type="checkbox"]:checked')).map(input => input.value);
      const revision = ++selectionRevision;
      const startedWithFocus = document.activeElement === continueButton;
      continueButton.disabled = true;
      status.textContent = 'Checking that these documents fit this transaction…';
      try {
        const result = await readPackageData('validate_agent_document_package_selection', { transaction, documents: selectedCodes });
        if (!modal.isConnected || revision !== selectionRevision) return;
        const confirmedCodes = result.selection?.documents;
        const confirmed = new Set(Array.isArray(confirmedCodes) ? confirmedCodes : []);
        const forms = selectedCodes.map(code => items.find(item => item.code === code));
        if (result.selection?.transaction !== transaction ||
            confirmedCodes?.length !== selectedCodes.length || confirmed.size !== selectedCodes.length ||
            selectedCodes.some(code => !confirmed.has(code)) || forms.some(item => !item)) {
          throw new Error('Could not confirm the selected documents.');
        }
        selectedForms = forms;
        root.hofCustomDocumentPackageSelection = { transaction, documents: selectedCodes };
        showDetails();
      } catch (error) {
        if (!modal.isConnected || revision !== selectionRevision) return;
        status.textContent = error?.name === 'AbortError'
          ? 'Checking your documents took too long. Your selection is still here. Please try again.'
          : safeError(error, 'We couldn’t check this selection. Please try again.');
        continueButton.disabled = false;
        if (startedWithFocus && document.activeElement === document.body) continueButton.focus({ preventScroll: true });
      }
    });

    const loadRecentPackages = async retryButton => {
      if (retryButton?.disabled) return;
      const startedWithFocus = retryButton && document.activeElement === retryButton;
      const shouldRestoreFocus = () => startedWithFocus &&
        (document.activeElement === retryButton || document.activeElement === document.body);
      if (retryButton) {
        retryButton.disabled = true;
        retryButton.textContent = 'Trying again…';
      }
      try {
        const recent = await readPackageData('list_agent_document_package_drafts');
        if (!modal.isConnected) return;
        if (!Array.isArray(recent.drafts)) throw new Error('Recent packages response was incomplete.');
        const restoreFocus = shouldRestoreFocus();
        if (!recent.drafts.length) {
          savedDrafts.hidden = true;
          savedDrafts.replaceChildren();
          if (restoreFocus) {
            const target = searchWrap.hidden ? modal.querySelector('#hofCustomPackageCancel') : searchInput;
            target.focus({ preventScroll: true });
          }
          return;
        }
        savedDrafts.hidden = false;
        savedDrafts.innerHTML = `<strong>Recent packages</strong><div class="hof-custom-package-recent-list">${recent.drafts.map(draft => {
          const transactionLabel = transactionLabels[draft.transaction] || 'Saved transaction';
          const documentCount = (draft.documents || []).length;
          const statusLabel = packageStatusLabels[draft.status] || 'Status unavailable';
          return `<button type="button" class="btn-secondary" data-draft-id="${esc(draft.id)}" data-draft-transaction="${esc(draft.transaction)}"><span>${esc((draft.clientNames || []).join(' & ') || 'Unnamed client')}</span><small>${esc(transactionLabel)} · ${esc(statusLabel)} · ${documentCount} document${documentCount === 1 ? '' : 's'}</small></button>`;
        }).join('')}</div>`;
        savedDrafts.querySelectorAll('[data-draft-id]').forEach(button => button.addEventListener('click', () => {
          root.hofOpenCustomDocumentPackage(button.dataset.draftTransaction, button.dataset.draftId, returnFocus);
        }));
        if (restoreFocus) savedDrafts.querySelector('[data-draft-id]')?.focus({ preventScroll: true });
      } catch {
        if (!modal.isConnected) return;
        const restoreFocus = shouldRestoreFocus();
        showRecentPackageLoadError(savedDrafts, loadRecentPackages);
        if (restoreFocus) savedDrafts.querySelector('button')?.focus({ preventScroll: true });
      }
    };

    if (!token()) {
      intro.textContent = 'Sign in to create or reopen a private package draft.';
      status.textContent = 'Your documents and client details have not been changed.';
      continueButton.hidden = true;
      return modal;
    }
    try {
      const [catalogResult, savedResult] = await loadCustomPackageStartupData(
        () => modal.isConnected ? readPackageData('get_agent_document_package_catalog') : null,
        savedId ? () => readPackageData('get_agent_document_package_draft', { packageId: savedId }) : null,
        () => loadRecentPackages(),
      );
      if (!modal.isConnected) return;
      if (catalogResult) {
        iabsProfileStatus = catalogResult.catalog.profileDocuments?.IABS?.status || 'unavailable';
        items = catalogResult.catalog.documents;
        const limit = catalogResult.catalog.selectionRules?.maxSignableDocuments;
        if (Number.isInteger(limit) && limit > 0) maxSignableDocuments = limit;
      }
      if (savedId) {
        if (!restoreSavedDraft(savedResult.draft)) {
          intro.textContent = 'Some documents in this saved package are unavailable in the library.';
          status.textContent = 'Your saved package is unchanged. Close it and try reopening it later.';
          continueButton.hidden = true;
          return modal;
        }
      } else if (root.hofCustomDocumentPackageSelection?.transaction === transaction) {
        selectedForms = (root.hofCustomDocumentPackageSelection.documents || [])
          .map(code => items.find(item => item.code === code)).filter(Boolean);
      }
      intro.textContent = 'The full HomeOfferFlow document library is shown. Select documents for this package, or open a separate workflow below.';
      if (!signatureStatusOnly.has(packageStatus) && !packageCreationPending) renderSelection(selectedForms.map(item => item.code));
      if (document.activeElement === dialog) modal.querySelector('#hofCustomPackageCancel').focus();
      if (savedId) {
        if (packageStatus === 'draft') { status.textContent = 'Draft reopened. Review the selected forms or update the client details.'; showSavedSummary(); }
        else showSavedSummary();
      }
    } catch (error) {
      if (!modal.isConnected) return;
      intro.textContent = safeError(error, 'We couldn’t load your package drafts. Please try again.');
      status.textContent = 'No draft was changed.';
      continueButton.hidden = true;
      const retry = document.createElement('button');
      retry.type = 'button'; retry.className = 'btn-secondary'; retry.textContent = 'Try again';
      retry.addEventListener('click', () => { root.hofOpenCustomDocumentPackage(transaction, savedId, returnFocus); });
      choices.appendChild(retry);
      if (document.activeElement === dialog) retry.focus();
    }
    return modal;
  };
})(window);
