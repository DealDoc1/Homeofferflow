import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadLocalBuildEnvironment } from '../src/config/local-build-environment.mjs';
import { runBuildPreflight } from './check-eas-build-env.mjs';

const mobileRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
runBuildPreflight(loadLocalBuildEnvironment(mobileRoot));
