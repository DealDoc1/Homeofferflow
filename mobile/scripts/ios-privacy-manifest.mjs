import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

function readReasonEntries(manifestPath) {
  const source = readFileSync(manifestPath, 'utf8');
  const requirements = [];
  for (const [, type, reasons] of source.matchAll(/<key>NSPrivacyAccessedAPIType<\/key>\s*<string>([^<]+)<\/string>[\s\S]*?<key>NSPrivacyAccessedAPITypeReasons<\/key>\s*<array>([\s\S]*?)<\/array>/g)) {
    for (const [, reason] of reasons.matchAll(/<string>([^<]+)<\/string>/g)) {
      requirements.push({ type, reason });
    }
  }
  return requirements;
}

export function collectRequiredReasonApis(packageRoots = [
  fileURLToPath(new URL('../node_modules/', import.meta.url))
]) {
  const requirements = new Map();
  const visit = (directory) => {
    let entries;
    try {
      entries = readdirSync(directory, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const entryPath = path.join(directory, entry.name);
      if (entry.isSymbolicLink()) continue;
      if (entry.isDirectory()) {
        visit(entryPath);
        continue;
      }
      if (!entry.isFile() || entry.name !== 'PrivacyInfo.xcprivacy') continue;
      for (const { type, reason } of readReasonEntries(entryPath)) {
        if (!requirements.has(type)) requirements.set(type, new Set());
        requirements.get(type).add(reason);
      }
    }
  };
  packageRoots.forEach(visit);
  return requirements;
}

export function validateIosPrivacyManifest(appConfig, requiredApis = collectRequiredReasonApis()) {
  const declaredEntries = appConfig?.expo?.ios?.privacyManifests?.NSPrivacyAccessedAPITypes;
  const declared = new Map();
  for (const entry of Array.isArray(declaredEntries) ? declaredEntries : []) {
    const type = entry?.NSPrivacyAccessedAPIType;
    const reasons = entry?.NSPrivacyAccessedAPITypeReasons;
    if (!type || !Array.isArray(reasons)) continue;
    if (!declared.has(type)) declared.set(type, new Set());
    reasons.forEach((reason) => declared.get(type).add(reason));
  }

  const missing = [];
  for (const [type, reasons] of requiredApis) {
    const declaredReasons = declared.get(type) || new Set();
    for (const reason of reasons) {
      if (!declaredReasons.has(reason)) missing.push(`${type} (${reason})`);
    }
  }
  return missing.length
    ? [`app.json expo.ios.privacyManifests is missing required-reason declarations for installed native SDKs: ${missing.join(', ')}.`]
    : [];
}
