/** Intl throws RangeError on an unknown zone; a half-typed zone must never take a screen down. */
export function safeTimeZone(timeZone: string | undefined): string {
  if (!timeZone) return 'UTC';
  try {
    new Intl.DateTimeFormat('en-US', { timeZone });
    return timeZone;
  } catch {
    return 'UTC';
  }
}

export function formatEventRange(startsAt: string, endsAt: string, timeZoneInput: string, locale = 'en-CA'): string {
  const timeZone = safeTimeZone(timeZoneInput);
  const start = new Date(startsAt);
  const end = new Date(endsAt);
  const day = new Intl.DateTimeFormat(locale, { weekday: 'short', month: 'short', day: 'numeric', timeZone });
  const time = new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit', timeZone });
  const zone = new Intl.DateTimeFormat(locale, { timeZoneName: 'short', timeZone })
    .formatToParts(start)
    .find((p) => p.type === 'timeZoneName')?.value;
  const sameDay = day.format(start) === day.format(end);
  const endText = sameDay ? time.format(end) : `${day.format(end)} ${time.format(end)}`;
  return `${day.format(start)}, ${time.format(start)} – ${endText}${zone ? ` ${zone}` : ''}`;
}

export function formatDateTime(iso: string, timeZoneInput: string, locale = 'en-CA'): string {
  return new Intl.DateTimeFormat(locale, {
    weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: safeTimeZone(timeZoneInput),
  }).format(new Date(iso));
}

/** Zones offered by the pickers; the device zone is added first when it is not in the list. */
export const COMMON_TIMEZONES = [
  'America/Vancouver', 'America/Edmonton', 'America/Winnipeg', 'America/Toronto', 'America/Halifax', 'America/St_Johns',
  'America/Los_Angeles', 'America/Denver', 'America/Chicago', 'America/New_York',
  'Asia/Shanghai', 'Asia/Hong_Kong', 'Asia/Taipei', 'Asia/Singapore', 'Asia/Tokyo', 'Australia/Sydney', 'Europe/London', 'UTC',
] as const;

export function deviceTimezone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
}
