/**
 * Whether a panic alert actually reached anyone.
 *
 * The server logs every alert, but notifies nobody when "Panic Button Alerts" is switched
 * off in the admin settings or no staff account is available. Never tell a student that
 * help is coming without checking this first.
 */
export function panicReachedStaff(response: unknown): boolean {
  const result = (response ?? {}) as { recipients_notified?: unknown; alerts_enabled?: unknown };
  if (result.alerts_enabled === false) return false;
  return Number(result.recipients_notified) > 0;
}

export const PANIC_NOT_DELIVERED =
  "Your alert was saved, but no counselor could be notified. Please call 393 or emergency services now.";
