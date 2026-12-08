import {
  computeSettlement, formatCents, selectPayers,
  type FinalizeResult, type Settlement, type SettlementInput, type SettlementResult,
} from '@badmintonsmash/shared';
import type { Deps } from '../deps';
import { conflict, notFound } from '../errors';
import { domainEvent } from '../notify/publisher';
import { eventKey, signupKey } from '../repo/keys';
import type { SignupRecord } from '../repo/signups';
import { ConditionFailedError, cond, type WriteOp } from '../repo/store';
import { assertHost } from './permissions';

/** Payers per the host's rule. The host pays a share like any attendee unless they waived their own row ("not paying a share"). */
function collectablePayers(event: { hostId: string }, roster: SignupRecord[], input: SettlementInput): string[] {
  const hostWaived = roster.some((s) => s.userId === event.hostId && s.paymentStatus === 'waived');
  return selectPayers(roster, input.payers, input.includeLateCancels).filter((id) => !(hostWaived && id === event.hostId));
}

async function loadForSettlement(deps: Deps, eventId: string, userId: string) {
  const event = await deps.events.get(eventId, true);
  if (!event) throw notFound('Event');
  assertHost(event, userId);
  return event;
}

export async function previewSettlement(deps: Deps, eventId: string, userId: string, input: SettlementInput): Promise<SettlementResult> {
  const event = await loadForSettlement(deps, eventId, userId);
  const roster = await deps.signups.listByEvent(eventId);
  const payerIds = collectablePayers(event, roster, input);
  return computeSettlement({ ...input, payerIds });
}

export async function getSettlement(deps: Deps, eventId: string, userId: string): Promise<Settlement | null> {
  const event = await loadForSettlement(deps, eventId, userId);
  return event.settlement ?? null;
}

/** Design §7: compute shares, write amounts to payers (keeping already-paid amounts), notify payers. */
export async function finalizeSettlement(deps: Deps, eventId: string, userId: string, input: SettlementInput): Promise<FinalizeResult> {
  const event = await loadForSettlement(deps, eventId, userId);
  if (!['open', 'closed', 'completed'].includes(event.status)) throw conflict(`Cannot settle a ${event.status} event`);
  const now = deps.now();
  if (Date.parse(event.startsAt) > now.getTime()) throw conflict('Settlement opens once the event has started');
  const roster = await deps.signups.listByEvent(eventId, true);
  const payerIds = collectablePayers(event, roster, input);
  if (payerIds.length === 0) throw conflict('No payers selected');
  const result = computeSettlement({ ...input, payerIds });
  const nowIso = now.toISOString();
  const currency = event.fee.currency;
  const warnings: string[] = [];
  const signupOps: WriteOp[] = [];
  for (const s of roster) {
    const amount = result.amounts[s.userId];
    if (amount !== undefined) {
      if (s.userId === event.hostId) {
        // The host's own share is auto-settled: they do not collect from themselves.
        signupOps.push({
          op: 'update',
          key: signupKey(eventId, s.userId),
          update: { set: { amountOwedCents: amount, paymentStatus: 'paid', paidAt: nowIso, updatedAt: nowIso } },
        });
        continue;
      }
      if (s.paymentStatus === 'paid') {
        if (s.amountOwedCents === undefined) {
          // Paid before the share was known (cash on the day): record the share, keep it paid.
          warnings.push(`${s.displayName} already marked paid; share is ${formatCents(amount, currency)}.`);
          signupOps.push({ op: 'update', key: signupKey(eventId, s.userId), update: { set: { amountOwedCents: amount, updatedAt: nowIso } } });
        } else if (s.amountOwedCents !== amount) {
          warnings.push(`${s.displayName} already paid ${formatCents(s.amountOwedCents, currency)}; the new share is ${formatCents(amount, currency)}.`);
        }
        continue;
      }
      signupOps.push({
        op: 'update',
        key: signupKey(eventId, s.userId),
        update: { set: { amountOwedCents: amount, paymentStatus: s.paymentStatus === 'waived' ? 'waived' : 'unpaid', updatedAt: nowIso } },
      });
    } else if (s.amountOwedCents !== undefined && s.paymentStatus !== 'paid') {
      signupOps.push({
        op: 'update',
        key: signupKey(eventId, s.userId),
        update: { set: { amountOwedCents: undefined, paymentStatus: undefined, claimedPaidAt: undefined, updatedAt: nowIso } },
      });
    }
  }
  const settlement: Settlement = {
    ...input,
    ...result,
    finalizedAt: nowIso,
    version: (event.settlement?.version ?? 0) + 1,
  };
  const eventOp: WriteOp = {
    op: 'update',
    key: eventKey(eventId),
    // settledPerPlayerCents / settledAt are the public-safe summary (EventPublic, EventSummary); `settlement` is host-only.
    update: { set: { settlement, settledPerPlayerCents: result.perPlayerCents, settledAt: nowIso, updatedAt: nowIso }, add: { version: 1 } },
    condition: cond.eq('version', event.version),
  };
  const batches: WriteOp[][] = [[eventOp, ...signupOps.slice(0, 99)]];
  for (let i = 99; i < signupOps.length; i += 100) batches.push(signupOps.slice(i, i + 100));
  try {
    for (const batch of batches) await deps.store.transact(batch);
  } catch (err) {
    if (err instanceof ConditionFailedError) throw conflict('The event changed, please try again');
    throw err;
  }
  const recipients = payerIds.filter((id) => id !== event.hostId); // the host is not told they owe themselves
  if (recipients.length) await deps.publisher.publish(
    domainEvent({
      type: 'fee.finalized',
      eventId,
      userIds: recipients,
      eventVersion: event.version + 1,
      dedupeSuffix: settlement.version,
      payload: { amounts: result.amounts, perPlayerCents: result.perPlayerCents, totalCents: result.totalCents },
      now,
    }),
  );
  return { settlement, warnings };
}
