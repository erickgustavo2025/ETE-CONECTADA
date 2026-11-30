import { crossAppDestination } from '../../../shared/navigation/cross-app-destination';

export function sitePortalDestination(requestHost: string | null) {
  const destination = crossAppDestination(
    process.env.PORTAL_LOGIN_URL || process.env.NEXT_PUBLIC_PORTAL_LOGIN_URL,
    {
      development: process.env.NODE_ENV === 'development',
      port: 3001,
      requestHost,
      lanHost: process.env.NEXT_PUBLIC_LAN_HOST,
    },
  );
  return (
    destination && {
      ...destination,
      href: new URL('/login', destination.href).href,
    }
  );
}
