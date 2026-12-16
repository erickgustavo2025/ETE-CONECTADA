import { configuredOrigin } from './portal-origin';

export function portalAccessEnabled(
  env: Record<string, string | undefined> = process.env,
) {
  if (env.NODE_ENV === 'development') return true;
  return (
    env.NODE_ENV === 'production' &&
    env.PORTAL_ACCESS_MODE === 'school' &&
    env.HTTPS_VERIFIED === 'true' &&
    configuredOrigin(env.PORTAL_PUBLIC_URL)?.startsWith('https://') === true
  );
}
