let completedOfferPdfOpenInFlight = false;
let activePdfLifetime = null;
let pendingCacheCleanups = 0;

export async function openCompletedOfferPdf({
  documentLabel = 'completed offer PDF',
  accessToken,
  offerId,
  auth,
  expectedUserId,
  downloadPdf,
  isAccountCurrent,
  createTemporaryFile,
  canPreviewFile,
  previewFile
}) {
  const label = documentLabel === 'prepared document PDF' ? documentLabel : 'completed offer PDF';
  const item = label === 'prepared document PDF' ? 'document' : 'offer';
  if (!String(accessToken || '').trim() || !String(offerId || '').trim()
      || typeof downloadPdf !== 'function' || typeof isAccountCurrent !== 'function'
      || typeof createTemporaryFile !== 'function' || typeof canPreviewFile !== 'function'
      || typeof previewFile !== 'function') {
    throw new Error(`Sign in again before opening the ${label}.`);
  }
  if (!isAccountCurrent()) throw new Error(`Sign in again before opening the ${label}.`);
  if (pendingCacheCleanups > 0) throw new Error('Private PDF cleanup is still running. Wait for it to finish, then try again.');
  if (completedOfferPdfOpenInFlight) {
    throw new Error(`Another ${label} is already opening. Wait for it to finish, then try again.`);
  }
  completedOfferPdfOpenInFlight = true;
  let releaseLifetime;
  activePdfLifetime = new Promise(resolve => { releaseLifetime = resolve; });

  let file;
  let previewOpened = false;
  try {
    const bytes = await downloadPdf({
      accessToken,
      offerId,
      ...(auth ? { auth, expectedUserId } : {})
    });
    if (!isAccountCurrent()) {
      throw new Error('Your account changed before the completed PDF opened. Refresh your workspace.');
    }
    file = await createTemporaryFile();
    await file.create({ overwrite: true });
    await file.write(bytes);
    if (!isAccountCurrent()) {
      throw new Error('Your account changed before the completed PDF opened. Refresh your workspace.');
    }
    if (!await canPreviewFile(file)) {
      throw new Error(item === 'offer' ? 'A PDF viewer is not available on this device. Open the offer in HomeOfferFlow to download the signed copy.' : 'A PDF viewer is not available on this device. Open the document in HomeOfferFlow to download the copy.');
    }
    if (!isAccountCurrent()) {
      throw new Error('Your account changed before the completed PDF opened. Refresh your workspace.');
    }
    await previewFile(file);
    if (!isAccountCurrent()) {
      throw new Error('Your account changed before the completed PDF opened. Refresh your workspace.');
    }
    previewOpened = true;
  } finally {
    try {
      if (file?.exists && !previewOpened) {
        try {
          await file.delete();
        } catch {
          // Remove incomplete cache files when the native viewer cannot open them.
        }
      }
    } finally {
      completedOfferPdfOpenInFlight = false;
      activePdfLifetime = null;
      releaseLifetime();
    }
  }
}

export async function clearCompletedOfferPdfCache(createTemporaryFile) {
  if (typeof createTemporaryFile !== 'function') return false;
  // Close the shared entry lane before waiting: no newer account can open a
  // private viewer between the old operation finishing and deletion completing.
  pendingCacheCleanups += 1;
  let file;
  try {
    const previous = activePdfLifetime;
    if (previous) await previous;
    file = await createTemporaryFile();
    if (!file || typeof file.exists !== 'boolean') return false;
    if (file.exists) await file.delete();
    return file.exists === false;
  } catch {
    // Another cleanup may have removed the same file; only observed absence
    // confirms that case. A failed/no-op delete must not grant fresh access.
    try { return Boolean(file) && file.exists === false; } catch { return false; }
  } finally {
    pendingCacheCleanups -= 1;
  }
}
