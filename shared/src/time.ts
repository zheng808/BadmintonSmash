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

/** Where most players are; the default for new sessions (not the device zone). */
export const DEFAULT_TIMEZONE = 'America/Vancouver';

/**
 * Provinces that stopped changing clocks in 2026 (B.C. from 2026-03-08, Alberta and N.W.T. from
 * 2026-11-01, Manitoba from 2026-10-31). Runtimes with older time-zone data (Node on Lambda, old
 * phones) still apply winter time and come out one hour early, so from the cut-over we pin these
 * zones to their permanent offset. Etc/GMT+7 means UTC-7.
 */
const PERMANENT_OFFSETS: Record<string, { since: number; fixed: string }> = {
  'America/Vancouver': { since: Date.UTC(2026, 10, 1), fixed: 'Etc/GMT+7' },
  'America/Edmonton': { since: Date.UTC(2026, 10, 1), fixed: 'Etc/GMT+6' },
  'America/Yellowknife': { since: Date.UTC(2026, 10, 1), fixed: 'Etc/GMT+6' },
  'America/Winnipeg': { since: Date.UTC(2026, 10, 1), fixed: 'Etc/GMT+5' },
};

/** The zone to hand to Intl for this instant: validated, and corrected for the 2026 Canadian changes. */
export function effectiveTimeZone(timeZone: string | undefined, at: Date | string | number): string {
  const tz = safeTimeZone(timeZone);
  const rule = PERMANENT_OFFSETS[tz];
  return rule && new Date(at).getTime() >= rule.since ? rule.fixed : tz;
}

export function formatEventRange(startsAt: string, endsAt: string, timeZoneInput: string, locale = 'en-CA'): string {
  const timeZone = effectiveTimeZone(timeZoneInput, startsAt);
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
    weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: effectiveTimeZone(timeZoneInput, iso),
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
