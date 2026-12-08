import type { Event, Signup, SignupPublic } from '@badmintonsmash/shared';

import { getLocale, t } from '@/i18n';
import { feeText } from '@/lib/fee';
import { formatRange } from '@/lib/format';

type RosterEntry = Signup | SignupPublic;

export function splitRoster<T extends RosterEntry>(roster: T[]): { confirmed: T[]; waitlisted: T[] } {
  const bySeq = (a: T, b: T) => a.seq - b.seq;
  return {
    confirmed: roster.filter((s) => s.status === 'confirmed').sort(bySeq),
    waitlisted: roster.filter((s) => s.status === 'waitlisted').sort(bySeq),
  };
}

/**
 * 接龙-style text for pasting into a WeChat group. The empty numbered slots invite people to add
 * themselves; the tail says how many spots are open and where to sign up, so every roster the host
 * pastes doubles as the recruiting post.
 */
export function rosterText(event: Pick<Event, 'title' | 'startsAt' | 'endsAt' | 'timezone' | 'venue' | 'capacity' | 'fee' | 'settledPerPlayerCents'>, roster: RosterEntry[], shareUrl: string): string {
  const { confirmed, waitlisted } = splitRoster(roster);
  const lines: string[] = [event.title, `${formatRange(event.startsAt, event.endsAt, event.timezone)} @ ${event.venue.name}`];
  // The group sees where exactly and how much before tapping the link.
  if (event.venue.address) lines.push(event.venue.address);
  lines.push(feeText(event, t(), getLocale()), '');
  const name = (s: RosterEntry) => `${s.displayName}${s.addedByHost ? t().share.addedMark : ''}`;
  // A ✅ after a name means the host has recorded their payment, so the pasted 接龙 shows who has paid.
  confirmed.forEach((s, i) => lines.push(`${i + 1}. ${name(s)}${s.paymentStatus === 'paid' ? ' ✅' : ''}`));
  for (let i = confirmed.length; i < event.capacity; i += 1) lines.push(`${i + 1}. `);
  if (waitlisted.length > 0) {
    lines.push('', `— ${t().share.rosterWaitlist} —`);
    waitlisted.forEach((s, i) => lines.push(`${i + 1}. ${name(s)}`));
  }
  const left = Math.max(0, event.capacity - confirmed.length);
  lines.push('', left > 0 ? t().share.spotsLeft(left) : t().share.full(waitlisted.length), t().share.cta(shareUrl));
  return lines.join('\n');
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  }
}
