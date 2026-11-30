export const siteMaintenanceMessageLimit = 400;

export function maintenanceMessage(value: unknown) {
  if (typeof value !== 'string' || /\p{Cc}/u.test(value)) return null;
  const message = value.trim();
  return message.length >= 3 && message.length <= siteMaintenanceMessageLimit
    ? message
    : null;
}

export const defaultMaintenanceMessage =
  'O site da escola está passando por manutenção. Os serviços do portal continuam disponíveis.';
