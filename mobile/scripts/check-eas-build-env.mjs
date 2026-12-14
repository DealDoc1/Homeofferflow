import { pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';
import { AUTH_REDIRECT_SCHEME } from '../src/auth/auth-redirect.mjs';

const SUPABASE_URL_KEY = 'EXPO_PUBLIC_SUPABASE_URL';
const SUPABASE_PUBLISHABLE_KEY = 'EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY';
// Forge 1.4.1 fixed the original issue and 1.4.3 includes its subsequent
// verification fixes. Keep exact versions so an unreviewed release fails closed.
const REVIEWED_NODE_FORGE_PATCHED_VERSIONS = new Set(['1.4.3']);

function isClientSafeSupabaseKey(value) {
  if (/^sb_publishable_.+/.test(value)) return true;

  // Supabase's legacy anon key is a JWT with role=anon. A service_role JWT
  // has elevated access and must never be bundled into a public mobile app.
  const parts = value.split('.');
  if (parts.length !== 3 || !parts[1]) return false;
  try {
    const claims = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
    return claims?.role === 'anon';
  } catch {
    return false;
  }
}

export function validateEasBuildEnvironment(environment = process.env, appConfig = null) {
  const errors = [];
  const supabaseUrl = String(environment[SUPABASE_URL_KEY] || '').trim();
  const publishableKey = String(environment[SUPABASE_PUBLISHABLE_KEY] || '').trim();

  if (!supabaseUrl) {
    errors.push(`${SUPABASE_URL_KEY} is missing. Set it in the selected EAS environment for cloud builds; local preflight reads an ignored mobile .env.local file or this shell.`);
  } else {
    try {
      const parsedUrl = new URL(supabaseUrl);
      if (parsedUrl.protocol !== 'https:' || parsedUrl.username || parsedUrl.password) {
        errors.push(`${SUPABASE_URL_KEY} must be an HTTPS URL without embedded credentials.`);
      }
    } catch {
      errors.push(`${SUPABASE_URL_KEY} must be a valid HTTPS URL.`);
    }
  }

  if (!publishableKey) {
    errors.push(`${SUPABASE_PUBLISHABLE_KEY} is missing. Set it in the selected EAS environment for cloud builds; local preflight reads an ignored mobile .env.local file or this shell.`);
  } else if (!isClientSafeSupabaseKey(publishableKey)) {
    errors.push(`${SUPABASE_PUBLISHABLE_KEY} must be a Supabase publishable key or legacy anon key; secret and service_role keys cannot be used in a mobile app.`);
  }
  const projectId = String(appConfig?.expo?.extra?.eas?.projectId || '').trim();
  if (!projectId) {
    errors.push('EAS project is not linked: app.json must define extra.eas.projectId.');
  } else if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(projectId)) {
    errors.push('app.json extra.eas.projectId must be a valid EAS project UUID.');
  }
  if (appConfig?.expo?.scheme !== AUTH_REDIRECT_SCHEME) {
    errors.push(`app.json expo.scheme must match the native sign-in callback scheme (${AUTH_REDIRECT_SCHEME}).`);
  }
  const iosBundleIdentifier = String(appConfig?.expo?.ios?.bundleIdentifier || '').trim();
  if (!iosBundleIdentifier) {
    errors.push('app.json expo.ios.bundleIdentifier is missing.');
  } else if (!/^[A-Za-z0-9][A-Za-z0-9-]*(?:\.[A-Za-z0-9][A-Za-z0-9-]*)+$/.test(iosBundleIdentifier)) {
    errors.push('app.json expo.ios.bundleIdentifier must be a reverse-DNS identifier.');
  }
  const androidPackage = String(appConfig?.expo?.android?.package || '').trim();
  if (!androidPackage) {
    errors.push('app.json expo.android.package is missing.');
  } else if (!/^[A-Za-z][A-Za-z0-9_]*(?:\.[A-Za-z][A-Za-z0-9_]*)+$/.test(androidPackage)) {
    errors.push('app.json expo.android.package must be a valid Android application ID.');
  }
  return errors;
}

function lockfileDependencyRequirements(lockfile, dependencyName) {
  if (!lockfile || typeof lockfile.packages !== 'object' || lockfile.packages === null) return [];
  const requirements = [];
  for (const [ownerPath, entry] of Object.entries(lockfile.packages)) {
    const declarations = ['dependencies', 'optionalDependencies', 'peerDependencies']
      .map(kind => entry?.[kind]?.[dependencyName])
      .filter(value => typeof value === 'string' && value.trim());
    if (!declarations.length) continue;
    const marker = '/node_modules/';
    const nestedAt = ownerPath.lastIndexOf(marker);
    const ownerName = nestedAt >= 0
      ? ownerPath.slice(nestedAt + marker.length)
      : ownerPath.replace(/^node_modules\//, '');
    for (const declaration of [...new Set(declarations)]) {
      requirements.push({
        owner: `${ownerName}@${entry?.version || 'unknown'}`,
        range: declaration,
      });
    }
  }
  return requirements.sort((a, b) => `${a.owner} (${a.range})`.localeCompare(`${b.owner} (${b.range})`));
}

function lockfileDependencyOwners(lockfile, dependencyName) {
  return lockfileDependencyRequirements(lockfile, dependencyName)
    .map(({ owner, range }) => `${owner} (${dependencyName} ${range})`);
}

export function validateNodeForgeLockfile(lockfile) {
  const errors = [];
  if (!lockfile || typeof lockfile.packages !== 'object' || lockfile.packages === null) {
    errors.push('The mobile lockfile does not expose a verifiable node-forge version; resolve the dependency audit before building.');
    return errors;
  }
  const entries = Object.entries(lockfile.packages).filter(([path]) =>
    path === 'node_modules/node-forge' || path.endsWith('/node_modules/node-forge'));
  const owners = lockfileDependencyOwners(lockfile, 'node-forge');
  if (!entries.length && owners.length) {
    errors.push(`The mobile lockfile declares node-forge for ${owners.join(', ')} but does not expose a resolved node-forge package; resolve the dependency audit before building.`);
    return errors;
  }
  for (const [path, entry] of entries) {
    const nodeForgeVersion = entry?.version;
    // A prerelease must not satisfy a release gate that requires a stable
    // security fix. Lockfile entries should identify exact registry releases.
    const parsedNodeForgeVersion = typeof nodeForgeVersion === 'string'
      ? nodeForgeVersion.match(/^(\d+)\.(\d+)\.(\d+)$/)
      : null;
    if (!parsedNodeForgeVersion) {
      errors.push(`The mobile lockfile entry ${path} does not expose a verifiable node-forge version; resolve the dependency audit before building.`);
      continue;
    }
    const versionParts = parsedNodeForgeVersion.slice(1, 4).map(Number);
    const affected = versionParts[0] < 1
      || (versionParts[0] === 1 && versionParts[1] < 4)
      || (versionParts[0] === 1 && versionParts[1] === 4 && versionParts[2] === 0);
    const ownerContext = owners.length ? ` Declared by ${owners.join(', ')}.` : '';
    if (affected) {
      errors.push(`node-forge@${nodeForgeVersion} at ${path} is affected by GHSA-86w9-cpqp-85rv.${ownerContext} Use the reviewed patched release before creating a signed build.`);
    } else if (!REVIEWED_NODE_FORGE_PATCHED_VERSIONS.has(nodeForgeVersion)) {
      errors.push(`node-forge@${nodeForgeVersion} at ${path} is not an explicitly reviewed patched release.${ownerContext} Review this exact version before creating a signed build.`);
    }
  }
  return errors;
}

export function validateZodLockfile(lockfile) {
  const errors = [];
  if (!lockfile || typeof lockfile.packages !== 'object' || lockfile.packages === null) {
    errors.push('The mobile lockfile does not expose a verifiable zod version; resolve the dependency audit before building.');
    return errors;
  }
  const entries = Object.entries(lockfile.packages).filter(([path]) =>
    path === 'node_modules/zod' || path.endsWith('/node_modules/zod'));
  for (const [path, entry] of entries) {
    const zodVersion = entry?.version;
    const parsedZodVersion = typeof zodVersion === 'string'
      ? zodVersion.match(/^(\d+)\.(\d+)\.(\d+)$/)
      : null;
    if (!parsedZodVersion) {
      errors.push(`The mobile lockfile entry ${path} does not expose a verifiable zod version; resolve the dependency audit before building.`);
      continue;
    }
    const [major, minor, patch] = parsedZodVersion.slice(1, 4).map(Number);
    const affected = major < 4 || (major === 4 && (minor < 6 || (minor === 6 && patch < 6)));
    if (affected) {
      const owners = lockfileDependencyOwners(lockfile, 'zod');
      const ownerContext = owners.length ? ` Declared by ${owners.join(', ')}.` : '';
      errors.push(`zod@${zodVersion} at ${path} is affected by GHSA-mrhx-c7xc-m3w5; patched versions start at 4.6.6.${ownerContext} Resolve a compatible dependency tree before creating a signed build.`);
      continue;
    }

    const incompatibleRequirements = lockfileDependencyRequirements(lockfile, 'zod')
      .filter(({ range }) => /^(?:\^|~|=)?3(?:\.|$)/.test(range));
    if (incompatibleRequirements.length) {
      const owners = incompatibleRequirements
        .map(({ owner, range }) => `${owner} (zod ${range})`)
        .join(', ');
      errors.push(`zod@${zodVersion} at ${path} is outside declared Zod 3 dependency ranges: ${owners}. Do not force the patched Zod 4 release into Expo tooling; resolve a compatible Expo dependency tree before creating a signed build.`);
    }
  }
  return errors;
}

export function formatEasBuildPreflight(errors) {
  const diagnostics = Array.isArray(errors) ? errors.filter(item => typeof item === 'string' && item.trim()) : [];
  const scopeNote = 'This check covers only a signed native iPhone/Android store build. It does not block the separate browser/PWA app.';
  if (!diagnostics.length) {
    return `${scopeNote}\n\nLocal iPhone and Android build checks passed. This does not create a build or verify store signing, account setup, sign-in callback settings, or device testing.`;
  }

  const engineeringBlockers = [];
  const projectSetup = [];
  if (diagnostics.some(message => /GHSA-|node-forge|zod(?:@| version)/.test(message))) {
    engineeringBlockers.push('The build tools still have unresolved security advisories. A compatible, reviewed fix is required before any signed build; do not bypass this check.');
  }
  const securityBlocked = engineeringBlockers.length > 0;
  if (!securityBlocked && diagnostics.some(message => /EXPO_PUBLIC_SUPABASE_(?:URL|PUBLISHABLE_KEY)/.test(message))) {
    projectSetup.push('For a local build, copy mobile/.env.example to mobile/.env.local from the repository root. For a cloud build, add the two public Supabase values to the selected EAS environment. Never put a service-role or secret key in the app.');
  }
  if (!securityBlocked && diagnostics.some(message => /EAS project|extra\.eas\.projectId/.test(message))) {
    projectSetup.push('A project owner must sign in to the Expo account that should own this app, then run `eas init` from the mobile folder to create or link its EAS project. This records the project ID in mobile/app.json.');
  }
  if (!securityBlocked && diagnostics.some(message => /bundleIdentifier|Android application ID|expo\.android\.package|expo\.scheme|sign-in callback/.test(message))) {
    projectSetup.push('Correct the store app identifiers or sign-in callback setting in the mobile app configuration.');
  }

  const sections = [];
  if (engineeringBlockers.length) {
    sections.push(`Release blocker (engineering):\n${engineeringBlockers.map(action => `- ${action}`).join('\n')}`);
    sections.push('No action from the project owner is needed yet. Wait for HomeOfferFlow engineering to clear the security review.');
  }
  if (projectSetup.length) {
    sections.push(`Build setup (project owner):\n${projectSetup.map(action => `- ${action}`).join('\n')}`);
  }
  const nextSteps = sections.length
    ? `What needs to happen next:\n${sections.join('\n\n')}`
    : 'Review the configuration checks below with the HomeOfferFlow project owner.';
  const currentDiagnostics = securityBlocked
    ? diagnostics.filter(message => /GHSA-|node-forge|zod(?:@| version)/.test(message))
    : diagnostics;
  const deferredOwnerSetup = securityBlocked
    ? '\n\nAfter engineering clears the security gate, the project owner can link the Expo project and configure its public build settings. No Expo sign-in or project setup is needed now.'
    : '';
  return `HomeOfferFlow is not ready for an iPhone or Android store build yet. No build or store submission was started.\n${scopeNote}\n\n${nextSteps}${deferredOwnerSetup}\n\nTechnical check details:\n${currentDiagnostics.map(message => `- ${message}`).join('\n')}`;
}

function readDependencyLockfile() {
  try {
    return JSON.parse(readFileSync(new URL('../package-lock.json', import.meta.url), 'utf8'));
  } catch {
    return null;
  }
}

export function runBuildPreflight(environment = process.env) {
  let appConfig = null;
  try {
    appConfig = JSON.parse(readFileSync(new URL('../app.json', import.meta.url), 'utf8'));
  } catch {
    // Report the actionable missing-project configuration below without
    // leaking app config contents into a build log.
  }
  const lockfile = readDependencyLockfile();
  const errors = [
    ...validateEasBuildEnvironment(environment, appConfig),
    ...validateNodeForgeLockfile(lockfile),
    ...validateZodLockfile(lockfile),
  ];
  if (errors.length) {
    console.error(formatEasBuildPreflight(errors));
    process.exitCode = 1;
    return;
  }
  console.log(formatEasBuildPreflight([]));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) runBuildPreflight();
