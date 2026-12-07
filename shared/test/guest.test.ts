import { describe, expect, it } from 'vitest';
import { CreateGuestInput, GuestCredentials, Profile, isGuestProfile } from '../src';

const base = { userId: 'u1', displayName: 'Alex', paymentHandles: {}, notificationPrefs: { emailNonEssential: true }, eventDefaults: {}, createdAt: '2026-12-07T00:00:00Z', updatedAt: '2026-12-07T00:00:00Z' };

describe('guest schemas (ACC-12)', () => {
  it('profiles may omit the email; that is what makes them guests', () => {
    expect(Profile.safeParse(base).success).toBe(true);
    expect(isGuestProfile(Profile.parse(base))).toBe(true);
    expect(isGuestProfile(Profile.parse({ ...base, email: 'a@b.co' }))).toBe(false);
    expect(Profile.safeParse({ ...base, email: 'not-an-email' }).success).toBe(false);
  });

  it('guest creation takes only a nickname', () => {
    expect(CreateGuestInput.safeParse({ displayName: '  小明 ' }).data).toEqual({ displayName: '小明' });
    expect(CreateGuestInput.safeParse({ displayName: 'A' }).success).toBe(false);
    expect(CreateGuestInput.safeParse({ displayName: 'Ok', email: 'a@b.co' }).success).toBe(false);
    expect(GuestCredentials.safeParse({ userId: 'u', username: 'u@guest.badmintonsmash.invalid', password: 'x' }).success).toBe(true);
  });
});
