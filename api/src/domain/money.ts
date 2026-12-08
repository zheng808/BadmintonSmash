import type { MoneySummary, OwedItem, OwedToMeItem } from '@badmintonsmash/shared';
import type { Deps } from '../deps';

export async function getMoney(deps: Deps, userId: string): Promise<MoneySummary> {
  const nowIso = deps.now().toISOString();
  const signups = (await deps.signups.listAllByUser(userId)).filter((s) => (s.amountOwedCents ?? 0) > 0);
  const events = await deps.events.batchGet(signups.map((s) => s.eventId));
  const hosts = await deps.users.batchGet([...events.values()].map((e) => e.hostId));
  const owed: OwedItem[] = [];
  for (const s of signups) {
    const e = events.get(s.eventId);
    if (!e || e.status === 'cancelled' || e.hostId === userId) continue; // nobody owes themselves
    const host = hosts.get(e.hostId);
    owed.push({
      eventId: e.eventId,
      title: e.title,
      startsAt: e.startsAt,
      timezone: e.timezone,
      hostId: e.hostId,
      hostDisplayName: e.hostDisplayName,
      paymentHandles: host?.paymentHandles ?? {},
      currency: e.fee.currency,
      amountOwedCents: s.amountOwedCents ?? 0,
      paymentStatus: s.paymentStatus ?? 'unpaid',
      ...(s.claimedPaidAt ? { claimedPaidAt: s.claimedPaidAt } : {}),
      ...(e.settledPerPlayerCents !== undefined ? { settledPerPlayerCents: e.settledPerPlayerCents } : {}),
    });
  }
  owed.sort((a, b) => (a.startsAt < b.startsAt ? 1 : -1));

  const hosted = await deps.events.listByHost(userId, { scope: 'all', nowIso, limit: 50 });
  const owedToMe: OwedToMeItem[] = [];
  for (const e of hosted.items) {
    if (e.status === 'cancelled' || e.status === 'draft') continue;
    // Every event that collects money: fixed fee, a settle-after estimate, or a finalised settlement.
    const collects = e.fee.mode === 'fixed' || e.fee.estimateCents !== undefined || e.settlement !== undefined;
    if (!collects) continue;
    const fallbackCents = e.fee.fixedAmountCents ?? e.fee.estimateCents ?? 0;
    const roster = await deps.signups.listByEvent(e.eventId);
    const rows = roster.filter(
      (s) => (s.status === 'confirmed' || (s.status === 'cancelled' && s.amountOwedCents !== undefined))
        && s.userId !== e.hostId, // the host's own share is in the split but is never collected
    );
    if (rows.length === 0) continue;
    let collected = 0, outstanding = 0, waived = 0, paidCount = 0, unpaidCount = 0, claimedCount = 0;
    for (const s of rows) {
      if (s.paymentStatus === 'paid') { collected += s.amountOwedCents ?? 0; paidCount++; }
      else if (s.paymentStatus === 'waived') waived += s.amountOwedCents ?? 0;
      else {
        outstanding += s.amountOwedCents ?? fallbackCents;
        unpaidCount++;
        if (s.claimedPaidAt) claimedCount++;
      }
    }
    owedToMe.push({
      eventId: e.eventId, title: e.title, startsAt: e.startsAt, timezone: e.timezone, currency: e.fee.currency,
      collectedCents: collected, outstandingCents: outstanding, waivedCents: waived, paidCount, unpaidCount, claimedCount,
    });
  }
  owedToMe.sort((a, b) => (a.startsAt < b.startsAt ? 1 : a.startsAt > b.startsAt ? -1 : 0));
  return { owed, owedToMe };
}
