// Shared transport guard. It never renders, rewrites, persists or sends a PDF.
const erasePdf = value => { if (value instanceof Uint8Array) value.fill(0); };
export async function readBoundedPrivatePdf(response, signal, {maxBytes = 5 * 1024 * 1024, error = () => new Error('The PDF could not be loaded.'), check = () => {}} = {}) {
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 5 || typeof error !== 'function' || typeof check !== 'function') throw new TypeError('A bounded PDF size and error adapter are required.');
  const rejectBody = () => { try { Promise.resolve(response.body?.cancel?.()).catch(() => {}); } catch {} throw error(); };
  if (signal?.aborted) rejectBody();
  if (String(response.headers?.get?.('content-type') || '').split(';')[0].trim().toLowerCase() !== 'application/pdf') rejectBody();
  const length = response.headers?.get?.('content-length');
  if (/^\d+$/.test(length || '') && Number(length) > maxBytes) rejectBody();
  let bytes, checkFailure;
  const ensureCurrent = () => {
    if (signal?.aborted) throw error();
    try { check(); } catch (cause) { checkFailure = {cause}; throw cause; }
  };
  try {
    ensureCurrent();
    if (typeof response.body?.getReader === 'function') {
      const reader = response.body.getReader(), chunks = []; let size = 0, done = false, cancelled = false;
      const cancel = () => {
        for (const chunk of chunks) erasePdf(chunk);
        if (cancelled) return;
        cancelled = true;
        try { Promise.resolve(reader.cancel()).catch(() => {}); } catch {}
      };
      signal?.addEventListener('abort', cancel, {once: true});
      try {
        ensureCurrent();
        while (!done) {
          const part = await reader.read();
          if (part.value instanceof Uint8Array) chunks.push(part.value);
          ensureCurrent();
          done = part.done === true;
          if (!done && !(part.value instanceof Uint8Array)) throw error();
          size += part.value?.byteLength || 0;
          if (size > maxBytes) throw error();
        }
        bytes = new Uint8Array(size); let offset = 0;
        for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
      } finally {
        signal?.removeEventListener('abort', cancel);
        if (!done) cancel();
        for (const chunk of chunks) erasePdf(chunk);
        try { reader.releaseLock(); } catch {}
      }
    } else bytes = new Uint8Array(await response.arrayBuffer()); // React Native fallback.
    ensureCurrent();
    if (bytes.length < 5 || bytes.length > maxBytes || ![37, 80, 68, 70, 45].every((value, index) => bytes[index] === value)) throw error();
    return bytes;
  } catch (cause) { erasePdf(bytes); throw checkFailure && checkFailure.cause === cause ? cause : error(); }
}

