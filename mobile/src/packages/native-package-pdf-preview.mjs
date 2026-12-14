// One private local file per app runtime; no browser or hosted document URL.
export function createNativePackagePdfPreview({File, Paths, output, fileName = 'homeofferflow-package-review.pdf'}) {
  if (!File || !Paths?.cache || !output?.available || !output?.open) throw TypeError('Native package PDF adapters are required.');
  if (!['homeofferflow-package-review.pdf','homeofferflow-invoice.pdf'].includes(fileName)) throw TypeError('Choose a supported private PDF cache.');
  let epoch = 0, pending = null;
  const cached = () => new File(Paths.cache, fileName);
  const remove = async () => {const file = cached(); if (file.exists) await file.delete();};
  return Object.freeze({
    open({bytes, action = 'preview', isCurrent = () => true, title = 'Document package PDF'}) {
      if (pending) return Promise.reject(Error('Another PDF is already opening. Wait for it to finish.'));
      if (!['preview', 'print', 'share'].includes(action) || !(bytes instanceof Uint8Array)
          || ![37, 80, 68, 70, 45].every((value, index) => bytes[index] === value)) return Promise.reject(Error('A readable PDF is required.'));
      const owned = new Uint8Array(bytes), request = epoch;
      const check = () => {if (request !== epoch || !isCurrent()) throw Error('The account changed before the PDF opened.');};
      const work = (async () => {
        let file, opened = false;
        try {
          check(); await remove(); check(); file = cached(); await file.create({overwrite: true}); check();
          await file.write(owned); check(); if (!await output.available(file, action)) throw Error('This PDF action is unavailable on this device.');
          check(); const result = await output.open(file, {action, title}); check();
          opened = action === 'preview' ? result?.opened === true : result?.dialogOpened === true; return result;
        } finally {owned.fill(0); if (file?.exists && !opened) await file.delete();}
      })();
      pending = work; work.finally(() => {if (pending === work) pending = null;}).catch(() => {}); return work;
    },
    async clear() {epoch++; if (pending) try {await pending;} catch { /* Remove interrupted copies below. */ } await remove(); return true;}
  });
}
