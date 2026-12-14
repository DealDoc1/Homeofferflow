import { parseProjectEnv } from '@expo/env';

export function loadLocalBuildEnvironment(projectRoot, systemEnvironment = process.env) {
  const parsed = parseProjectEnv(projectRoot, {
    mode: systemEnvironment.NODE_ENV,
    silent: true,
    systemEnv: systemEnvironment
  });

  // Expo gives existing shell values priority over local .env values.
  return { ...parsed.env, ...systemEnvironment };
}
