const FORMAT_VERSION = 1;
const DEFAULT_CHUNK_BYTES = 1_500;
const DEFAULT_MAX_BYTES = 16_000;

function utf8Length(value) {
  let bytes = 0;
  for (const character of value) {
    const point = character.codePointAt(0);
    bytes += point <= 0x7f ? 1 : point <= 0x7ff ? 2 : point <= 0xffff ? 3 : 4;
  }
  return bytes;
}

function splitUtf8(value, maximumBytes) {
  const chunks = [];
  let chunk = '';
  let bytes = 0;

  for (const character of value) {
    const point = character.codePointAt(0);
    const size = point <= 0x7f ? 1 : point <= 0x7ff ? 2 : point <= 0xffff ? 3 : 4;
    if (bytes + size > maximumBytes && chunk) {
      chunks.push(chunk);
      chunk = '';
      bytes = 0;
    }
    chunk += character;
    bytes += size;
  }
  if (chunk) chunks.push(chunk);
  return chunks;
}

function safeKey(key) {
  const value = String(key || '');
  if (!value || value.length > 120 || !/^[A-Za-z0-9._-]+$/.test(value)) {
    throw new Error('Unsupported secure session storage key.');
  }
  return value;
}

function parseGenerationPointer(value) {
  if (!value) return null;
  try {
    const manifest = JSON.parse(value);
    if (typeof manifest?.generation === 'string' && /^[a-z0-9]+$/.test(manifest.generation) &&
        Number.isInteger(manifest.parts) && manifest.parts > 0 && manifest.parts <= 16 &&
        manifest.generation.length <= 24) {
      return { generation: manifest.generation, parts: manifest.parts };
    }
  } catch {}
  return null;
}

function parseManifest(value) {
  const pointer = parseGenerationPointer(value);
  if (!pointer) return null;
  try {
    const manifest = JSON.parse(value);
    if (manifest?.version === FORMAT_VERSION && Number.isInteger(manifest.bytes) &&
        manifest.bytes > 0 && manifest.bytes <= DEFAULT_MAX_BYTES) {
      return { ...pointer, bytes: manifest.bytes };
    }
  } catch {}
  return null;
}

/**
 * Supabase Auth storage adapter backed only by Expo SecureStore.
 * Each value is staged in small encrypted chunks and becomes visible only
 * after its manifest is written, so an interrupted refresh cannot mix tokens.
 */
export function createSecureSessionStorage(secureStore, options = {}) {
  if (!secureStore?.getItemAsync || !secureStore?.setItemAsync || !secureStore?.deleteItemAsync) {
    throw new TypeError('A compatible SecureStore implementation is required.');
  }
  const chunkBytes = options.chunkBytes ?? DEFAULT_CHUNK_BYTES;
  const maxBytes = options.maxBytes ?? DEFAULT_MAX_BYTES;
  if (!Number.isInteger(chunkBytes) || chunkBytes < 256 || chunkBytes > DEFAULT_CHUNK_BYTES ||
      !Number.isInteger(maxBytes) || maxBytes < chunkBytes || maxBytes > DEFAULT_MAX_BYTES) {
    throw new RangeError('Secure session storage limits are invalid.');
  }

  const namespace = options.namespace || 'hof.auth.v1';
  const secureOptions = options.secureOptions || {};
  let queue = Promise.resolve();
  let generationCounter = 0;
  const enqueue = (operation) => {
    const result = queue.then(operation, operation);
    queue = result.catch(() => {});
    return result;
  };
  const manifestKey = (key) => `${namespace}.${safeKey(key)}.manifest`;
  const chunkKey = (key, generation, index) => `${namespace}.${safeKey(key)}.${generation}.${index}`;

  async function deleteGeneration(key, generation, parts) {
    await Promise.all(Array.from({ length: parts }, (_, index) =>
      secureStore.deleteItemAsync(chunkKey(key, generation, index), secureOptions)));
  }

  async function discardGeneration(key, name, manifest) {
    // Clear the visible pointer first, so a cleanup failure cannot make a
    // damaged token generation look restorable on the next app launch.
    await secureStore.deleteItemAsync(name, secureOptions);
    await deleteGeneration(key, manifest.generation, manifest.parts);
  }

  return {
    getItem(key) {
      return enqueue(async () => {
        const name = manifestKey(key);
        const manifestValue = await secureStore.getItemAsync(name, secureOptions);
        const manifest = parseManifest(manifestValue);
        if (!manifest) {
          if (manifestValue) {
            const orphaned = parseGenerationPointer(manifestValue);
            await secureStore.deleteItemAsync(name, secureOptions);
            if (orphaned) await deleteGeneration(key, orphaned.generation, orphaned.parts);
          }
          return null;
        }

        const chunks = await Promise.all(Array.from({ length: manifest.parts }, (_, index) =>
          secureStore.getItemAsync(chunkKey(key, manifest.generation, index), secureOptions)));
        if (chunks.some((chunk) => typeof chunk !== 'string')) {
          await discardGeneration(key, name, manifest);
          return null;
        }
        const value = chunks.join('');
        if (utf8Length(value) !== manifest.bytes || manifest.bytes > maxBytes) {
          await discardGeneration(key, name, manifest);
          return null;
        }
        return value;
      });
    },

    setItem(key, value) {
      return enqueue(async () => {
        const text = String(value);
        const bytes = utf8Length(text);
        if (!bytes || bytes > maxBytes) throw new RangeError('Secure session value is outside the supported size.');

        const name = manifestKey(key);
        const oldManifest = parseManifest(await secureStore.getItemAsync(name, secureOptions));
        const generation = `${Date.now().toString(36)}${(++generationCounter).toString(36)}`;
        const chunks = splitUtf8(text, chunkBytes);
        const written = [];

        try {
          for (const [index, chunk] of chunks.entries()) {
            const itemKey = chunkKey(key, generation, index);
            await secureStore.setItemAsync(itemKey, chunk, secureOptions);
            written.push(itemKey);
          }
          await secureStore.setItemAsync(name, JSON.stringify({
            version: FORMAT_VERSION,
            generation,
            parts: chunks.length,
            bytes
          }), secureOptions);
        } catch (error) {
          await Promise.all(written.map((itemKey) => secureStore.deleteItemAsync(itemKey, secureOptions).catch(() => {})));
          throw error;
        }

        if (oldManifest) await deleteGeneration(key, oldManifest.generation, oldManifest.parts);
      });
    },

    removeItem(key) {
      return enqueue(async () => {
        const name = manifestKey(key);
        const manifestValue = await secureStore.getItemAsync(name, secureOptions);
        // Even if the app cannot read this manifest version, a bounded
        // generation pointer still identifies the token chunks that logout
        // must remove.
        const generation = parseManifest(manifestValue) || parseGenerationPointer(manifestValue);
        // Remove the pointer first. A crash during cleanup then fails closed.
        await secureStore.deleteItemAsync(name, secureOptions);
        if (generation) await deleteGeneration(key, generation.generation, generation.parts);
      });
    }
  };
}

export const secureSessionStorageLimits = Object.freeze({
  chunkBytes: DEFAULT_CHUNK_BYTES,
  maxBytes: DEFAULT_MAX_BYTES
});
