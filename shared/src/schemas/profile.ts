import { z } from 'zod';
import { Cents, Currency, IsoDateTime, SkillLevel, Timezone, UserId } from './common';

const handle = z.string().trim().max(120);

export const PaymentHandles = z.strictObject({
  etransfer: handle.optional(),
  /** WeChat ID for WeChat Pay transfers. */
  wechat: handle.optional(),
  alipay: handle.optional(),
  venmo: handle.optional(),
  zelle: handle.optional(),
  paypal: handle.optional(),
  other: z.string().trim().max(200).optional(),
});
export type PaymentHandles = z.infer<typeof PaymentHandles>;

export const NotificationPrefs = z.strictObject({
  /** Non-essential emails (reminders, digests). Essential ones cannot be disabled. */
  emailNonEssential: z.boolean(),
});
export type NotificationPrefs = z.infer<typeof NotificationPrefs>;

export const Locale = z.enum(['en', 'zh-CN']);
export type Locale = z.infer<typeof Locale>;

export const EventDefaults = z.strictObject({
  currency: Currency.optional(),
  shuttleUnitCostCents: Cents.optional(),
  timezone: Timezone.optional(),
});
export type EventDefaults = z.infer<typeof EventDefaults>;

export const DisplayName = z.string().trim().min(2).max(40);

export const Profile = z.object({
  userId: UserId,
  /**
   * Absent for guests (nickname-only accounts, ACC-12). A guest gains an email by verifying one
   * from Profile; until then they get no email notifications and cannot sign in on another device.
   */
  email: z.email().optional(),
  displayName: z.string(),
  phone: z.string().optional(),
  locale: Locale.optional(),
  skillLevel: SkillLevel.optional(),
  paymentHandles: PaymentHandles,
  notificationPrefs: NotificationPrefs,
  eventDefaults: EventDefaults,
  createdAt: IsoDateTime,
  updatedAt: IsoDateTime,
});
export type Profile = z.infer<typeof Profile>;

/** A guest is a profile without a verified email. */
export function isGuestProfile(p: Pick<Profile, 'email'>): boolean {
  return !p.email;
}

export const UpdateProfileInput = z.strictObject({
  displayName: DisplayName,
  phone: z.string().trim().max(30).optional(),
  locale: Locale.optional(),
  /** `null` clears the level. */
  skillLevel: SkillLevel.nullable().optional(),
  paymentHandles: PaymentHandles.optional(),
  notificationPrefs: NotificationPrefs.partial().optional(),
  eventDefaults: EventDefaults.optional(),
});
export type UpdateProfileInput = z.infer<typeof UpdateProfileInput>;

/** POST /public/guest: create a nickname-only account (no email, no code). */
export const CreateGuestInput = z.strictObject({ displayName: DisplayName });
export type CreateGuestInput = z.infer<typeof CreateGuestInput>;

/**
 * What the client keeps (secure storage) to sign the guest back in silently. The password is
 * random, permanent and never shown; attaching an email later changes `username` to that email.
 */
export const GuestCredentials = z.object({ userId: UserId, username: z.string(), password: z.string() });
export type GuestCredentials = z.infer<typeof GuestCredentials>;
