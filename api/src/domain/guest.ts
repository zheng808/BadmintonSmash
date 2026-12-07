import type { CreateGuestInput, GuestCredentials, Profile } from '@badmintonsmash/shared';
import type { Deps } from '../deps';
import { AppError } from '../errors';
import { ConditionFailedError, cond } from '../repo/store';

/** New guests allowed per source IP per clock hour (on top of the API Gateway route throttle). */
export const GUEST_LIMIT_PER_IP = 20;
const HOUR_MS = 3_600_000;

/** Atomic per-IP counter in an hourly bucket; the item expires on its own via the table TTL. */
async function takeGuestSlot(deps: Deps, ip: string): Promise<void> {
  const bucket = Math.floor(deps.now().getTime() / HOUR_MS);
  const key = { PK: `RATE#guest#${ip}`, SK: `H#${bucket}` };
  const ttl = Math.floor(((bucket + 2) * HOUR_MS) / 1000);
  try {
    await deps.store.update(key, { add: { count: 1 }, set: { type: 'RATE', ttl } }, cond.or(cond.notExists('PK'), cond.lt('count', GUEST_LIMIT_PER_IP)));
  } catch (err) {
    if (err instanceof ConditionFailedError) throw new AppError('rate_limited', 'Too many new guests from this network. Try again in an hour.');
    throw err;
  }
}

/**
 * ACC-12: nickname-only account. Creates a confirmed pool user with a random permanent password and
 * the profile row (no email), and returns the credentials the client stores to sign in silently.
 * Everything downstream (signups, money, hosting) treats the guest like any other user.
 */
export async function createGuest(deps: Deps, input: CreateGuestInput, ip: string): Promise<GuestCredentials> {
  await takeGuestSlot(deps, ip);
  const created = await deps.userDirectory.createGuest(input.displayName);
  const nowIso = deps.now().toISOString();
  const profile: Profile = {
    userId: created.userId,
    displayName: input.displayName,
    paymentHandles: {},
    notificationPrefs: { emailNonEssential: true },
    eventDefaults: {},
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  await deps.users.create(profile);
  deps.logger.info('guest created', { userId: created.userId });
  return { userId: created.userId, username: created.username, password: created.password };
}
