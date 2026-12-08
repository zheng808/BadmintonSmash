import type { HostUpdateSignupInput, JoinResult, Signup, UpdateMySignupInput } from '@badmintonsmash/shared';
import { Signup as SignupSchema } from '@badmintonsmash/shared';
import { nanoid } from 'nanoid';
import type { Deps } from '../deps';
import { conflict, notFound } from '../errors';
import { domainEvent } from '../notify/publisher';
import { cond } from '../repo/store';
import { joinEvent } from './join';
import { removeFromEvent } from './leave';
import { ensureProfile } from './me';
import { assertHost } from './permissions';

export const toSignupDto = (s: unknown): Signup => SignupSchema.parse(s);

export async function hostUpdateSignup(deps: Deps, eventId: string, hostId: string, targetUserId: string, input: HostUpdateSignupInput): Promise<Signup> {
  const event = await deps.events.get(eventId, true);
  if (!event) throw notFound('Event');
  assertHost(event, hostId);
  const signup = await deps.signups.get(eventId, targetUserId, true);
  if (!signup) throw notFound('Signup');
  const now = deps.now();
  const nowIso = now.toISOString();
  const set: Record<string, unknown> = { updatedAt: nowIso };
  if (input.attended !== undefined) {
    if (signup.status !== 'confirmed') throw conflict('Only confirmed players have attendance');
    set.attended = input.attended;
  }
  if (input.amountOwedCents !== undefined) {
    set.amountOwedCents = input.amountOwedCents;
    if (!signup.paymentStatus && input.paymentStatus === undefined) set.paymentStatus = 'unpaid';
  }
  if (input.paymentStatus !== undefined) {
    // Allowed before settlement too: the host may collect cash on the day. If no amount is known yet,
    // fall back to the fixed fee or the host's estimate; otherwise the status alone is recorded.
    set.paymentStatus = input.paymentStatus;
    set.paidAt = input.paymentStatus === 'paid' ? nowIso : undefined;
    // After settlement, a paid row kept its pre-paid amount; sending it back to unpaid re-syncs it to the share.
    if (input.paymentStatus === 'unpaid' && signup.paymentStatus === 'paid' && event.settlement && input.amountOwedCents === undefined) {
      const share = event.settlement.amounts[targetUserId] ?? event.settledPerPlayerCents;
      if (share !== undefined) set.amountOwedCents = share;
    }
    if (signup.amountOwedCents === undefined && input.amountOwedCents === undefined) {
      const fallback = input.paymentStatus === 'paid' ? (event.fee.fixedAmountCents ?? event.fee.estimateCents) : event.fee.fixedAmountCents;
      if (fallback !== undefined) set.amountOwedCents = fallback;
    }
  }
  const updated = await deps.signups.update(eventId, targetUserId, { set }, cond.exists('PK'));
  if (input.paymentStatus === 'paid' && signup.paymentStatus !== 'paid') {
    await deps.publisher.publish(
      domainEvent({
        type: 'payment.recorded', eventId, userIds: [targetUserId], eventVersion: event.version, dedupeSuffix: nowIso,
        payload: { amountOwedCents: updated.amountOwedCents ?? 0 }, now,
      }),
    );
  }
  return toSignupDto(updated);
}

export async function updateMySignup(deps: Deps, eventId: string, userId: string, input: UpdateMySignupInput): Promise<Signup> {
  const signup = await deps.signups.get(eventId, userId, true);
  if (!signup) throw notFound('Signup');
  const now = deps.now();
  const nowIso = now.toISOString();
  const set: Record<string, unknown> = { updatedAt: nowIso };
  if ('note' in input) set.note = input.note;
  let newlyClaimed = false;
  if (input.claimedPaid) {
    // "I've paid" is allowed for any confirmed player (even before the share is known) and for a
    // late-cancelled player the host charged; it is a one-time flag until the host confirms.
    const chargeable = signup.status === 'confirmed' || (signup.status === 'cancelled' && signup.amountOwedCents !== undefined);
    if (!chargeable || signup.paymentStatus === 'paid') throw conflict('Nothing to mark as paid');
    if (!signup.claimedPaidAt) {
      set.claimedPaidAt = nowIso;
      newlyClaimed = true;
    }
  }
  const updated = await deps.signups.update(eventId, userId, { set }, cond.exists('PK'));
  if (newlyClaimed) {
    const event = await deps.events.get(eventId);
    if (event) {
      await deps.publisher.publish(
        domainEvent({
          type: 'payment.claimed',
          eventId,
          userIds: [event.hostId],
          eventVersion: event.version,
          dedupeSuffix: `${userId}:${nowIso}`,
          payload: {
            playerId: userId,
            playerName: updated.displayName,
            ...(updated.amountOwedCents !== undefined ? { amountOwedCents: updated.amountOwedCents } : {}),
          },
          now,
        }),
      );
    }
  }
  return toSignupDto(updated);
}

export async function hostRemoveSignup(deps: Deps, eventId: string, hostId: string, targetUserId: string, reason?: string): Promise<Signup> {
  const event = await deps.events.get(eventId, true);
  if (!event) throw notFound('Event');
  assertHost(event, hostId);
  return toSignupDto(await removeFromEvent(deps, eventId, targetUserId, reason));
}

export async function hostAddSignupByEmail(deps: Deps, eventId: string, hostId: string, email: string): Promise<JoinResult> {
  const event = await deps.events.get(eventId, true);
  if (!event) throw notFound('Event');
  assertHost(event, hostId);
  const targetId = await deps.userDirectory.findUserIdByEmail(email);
  if (!targetId) throw notFound('No account with that email');
  await ensureProfile(deps, targetId);
  const out = await joinEvent(deps, eventId, targetId, { force: true });
  return { signup: toSignupDto(out.signup), ...(out.position !== undefined ? { position: out.position } : {}) };
}

/** Host adds a friend by name only: a placeholder signup (no account, no notifications) that takes a spot like anyone else. */
export async function hostAddSignupByName(deps: Deps, eventId: string, hostId: string, displayName: string): Promise<JoinResult> {
  const event = await deps.events.get(eventId, true);
  if (!event) throw notFound('Event');
  assertHost(event, hostId);
  const out = await joinEvent(deps, eventId, `friend_${nanoid(10)}`, { force: true, silent: true, friendName: displayName });
  return { signup: toSignupDto(out.signup), ...(out.position !== undefined ? { position: out.position } : {}) };
}
