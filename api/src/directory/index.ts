import {
  AdminCreateUserCommand, AdminDeleteUserCommand, AdminGetUserCommand, AdminSetUserPasswordCommand,
  CognitoIdentityProviderClient, ListUsersCommand,
} from '@aws-sdk/client-cognito-identity-provider';
import { randomBytes, randomUUID } from 'node:crypto';

/** What the identity provider knows about a user; `givenName`/`name` come from federated IdPs such as Google. */
export interface UserIdentity {
  email?: string;
  /** True once the pool has verified the email (code confirmed, or a federated IdP vouched for it). */
  emailVerified?: boolean;
  givenName?: string;
  name?: string;
}

export interface GuestCreated {
  userId: string;
  /** Sign-in name for the password flow (the placeholder email; the pool uses email as username). */
  username: string;
  password: string;
}

/**
 * The pool signs in by email (UsernameAttributes=email, immutable after creation), so a guest is
 * created with a placeholder address under this reserved, undeliverable domain (RFC 2606). It is
 * never shown, never emailed and never treated as the person's email anywhere in the API.
 */
export const GUEST_EMAIL_DOMAIN = 'guest.badmintonsmash.invalid';
export const isGuestEmail = (email: string): boolean => email.toLowerCase().endsWith(`@${GUEST_EMAIL_DOMAIN}`);

/** 32 chars with upper, lower and digits, satisfying the pool's password policy. */
export function randomGuestPassword(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  const bytes = randomBytes(29);
  let out = 'Gs7'; // guarantee one of each class regardless of the random tail
  for (const b of bytes) out += alphabet[b % alphabet.length];
  return out;
}

/** Lookups against the identity provider (Cognito in AWS, a map in tests/local). */
export interface UserDirectory {
  getIdentity(userId: string): Promise<UserIdentity | undefined>;
  getEmail(userId: string): Promise<string | undefined>;
  findUserIdByEmail(email: string): Promise<string | undefined>;
  /** Creates a confirmed nickname-only user with a random permanent password (ACC-12). */
  createGuest(displayName: string): Promise<GuestCreated>;
  deleteUser(userId: string): Promise<void>;
}

export class CognitoDirectory implements UserDirectory {
  constructor(
    private readonly client: CognitoIdentityProviderClient,
    private readonly userPoolId: string,
  ) {}

  async getIdentity(userId: string): Promise<UserIdentity | undefined> {
    try {
      const out = await this.client.send(new AdminGetUserCommand({ UserPoolId: this.userPoolId, Username: userId }));
      const attr = (name: string) => out.UserAttributes?.find((a) => a.Name === name)?.Value;
      const identity: UserIdentity = {};
      const email = attr('email');
      if (email && !isGuestEmail(email)) {
        identity.email = email;
        identity.emailVerified = attr('email_verified') === 'true';
      }
      const givenName = attr('given_name'); if (givenName) identity.givenName = givenName;
      const name = attr('name'); if (name) identity.name = name;
      return identity;
    } catch (err) {
      if ((err as { name?: string }).name === 'UserNotFoundException') return undefined;
      throw err;
    }
  }

  async getEmail(userId: string): Promise<string | undefined> {
    return (await this.getIdentity(userId))?.email;
  }

  async findUserIdByEmail(email: string): Promise<string | undefined> {
    if (email.includes('"') || email.includes('\\')) return undefined;
    const out = await this.client.send(
      new ListUsersCommand({ UserPoolId: this.userPoolId, Filter: `email = "${email.toLowerCase()}"`, Limit: 1 }),
    );
    const user = out.Users?.[0];
    return user?.Attributes?.find((a) => a.Name === 'sub')?.Value ?? user?.Username;
  }

  async createGuest(displayName: string): Promise<GuestCreated> {
    const username = `guest-${randomUUID()}@${GUEST_EMAIL_DOMAIN}`;
    const password = randomGuestPassword();
    const created = await this.client.send(
      new AdminCreateUserCommand({
        UserPoolId: this.userPoolId,
        Username: username,
        // No invitation message: the address is a placeholder and cannot receive mail.
        MessageAction: 'SUPPRESS',
        UserAttributes: [
          { Name: 'email', Value: username },
          { Name: 'email_verified', Value: 'false' },
          { Name: 'name', Value: displayName },
        ],
      }),
    );
    const userId = created.User?.Attributes?.find((a) => a.Name === 'sub')?.Value ?? created.User?.Username;
    if (!userId) throw new Error('Cognito did not return a user id for the guest');
    // Permanent password moves the user from FORCE_CHANGE_PASSWORD to CONFIRMED.
    await this.client.send(new AdminSetUserPasswordCommand({ UserPoolId: this.userPoolId, Username: userId, Password: password, Permanent: true }));
    return { userId, username, password };
  }

  async deleteUser(userId: string): Promise<void> {
    try {
      await this.client.send(new AdminDeleteUserCommand({ UserPoolId: this.userPoolId, Username: userId }));
    } catch (err) {
      if ((err as { name?: string }).name !== 'UserNotFoundException') throw err;
    }
  }
}

export class MemoryDirectory implements UserDirectory {
  private readonly emails = new Map<string, string>();
  private readonly verified = new Set<string>();
  private readonly names = new Map<string, Pick<UserIdentity, 'givenName' | 'name'>>();
  private readonly guests = new Map<string, GuestCreated>();
  private guestSeq = 0;

  /**
   * @param fallbackDomain when set (local dev with DEV_AUTH), unknown users resolve to
   *   `<userId>@<fallbackDomain>` so a fresh `x-dev-user` can act before ever calling /me.
   */
  constructor(private readonly fallbackDomain?: string) {}

  setEmail(userId: string, email: string, verified = true): void {
    this.emails.set(userId, email.toLowerCase());
    if (verified) this.verified.add(userId);
    else this.verified.delete(userId);
  }

  /** Registers a federated-style identity with name attributes (what Google sign-in produces). */
  setIdentity(userId: string, identity: UserIdentity): void {
    if (identity.email) this.setEmail(userId, identity.email, identity.emailVerified ?? true);
    const names: Pick<UserIdentity, 'givenName' | 'name'> = {};
    if (identity.givenName) names.givenName = identity.givenName;
    if (identity.name) names.name = identity.name;
    this.names.set(userId, names);
  }

  /** Test helper: the credentials handed to a guest, keyed by user id. */
  guestCredentials(userId: string): GuestCreated | undefined {
    return this.guests.get(userId);
  }

  async getIdentity(userId: string): Promise<UserIdentity | undefined> {
    const email = await this.getEmail(userId);
    if (!email) return this.guests.has(userId) ? {} : undefined;
    return { email, emailVerified: this.verified.has(userId), ...(this.names.get(userId) ?? {}) };
  }

  async getEmail(userId: string): Promise<string | undefined> {
    const known = this.emails.get(userId);
    if (known || !this.fallbackDomain || this.guests.has(userId)) return known;
    const synthesized = `${userId.toLowerCase()}@${this.fallbackDomain}`;
    this.emails.set(userId, synthesized);
    this.verified.add(userId);
    return synthesized;
  }

  async findUserIdByEmail(email: string): Promise<string | undefined> {
    const target = email.toLowerCase();
    for (const [id, e] of this.emails) if (e === target) return id;
    return undefined;
  }

  async createGuest(displayName: string): Promise<GuestCreated> {
    this.guestSeq += 1;
    const userId = `guest-${this.guestSeq}`;
    const created: GuestCreated = { userId, username: `${userId}@${GUEST_EMAIL_DOMAIN}`, password: randomGuestPassword() };
    this.guests.set(userId, created);
    this.names.set(userId, { name: displayName });
    return created;
  }

  async deleteUser(userId: string): Promise<void> {
    this.emails.delete(userId);
    this.verified.delete(userId);
    this.names.delete(userId);
    this.guests.delete(userId);
  }
}
