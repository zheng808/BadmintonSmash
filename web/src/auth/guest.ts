import { GuestCredentials } from '@badmintonsmash/shared';
import { signIn } from 'aws-amplify/auth';

import { api } from '@/api/client';

/**
 * Nickname-only accounts (ACC-12). The API creates a real pool user with a random permanent
 * password; the browser keeps that secret in localStorage so the guest can be signed back in
 * silently when the session expires. Losing the browser profile loses the guest, by design.
 */
const KEY = 'auth:guest';

function store(): Storage | undefined {
  try {
    return globalThis.localStorage;
  } catch {
    return undefined;
  }
}

function errorName(e: unknown): string {
  return e && typeof e === 'object' && 'name' in e ? String((e as { name: unknown }).name) : '';
}

export function loadGuestCredentials(): GuestCredentials | undefined {
  const raw = store()?.getItem(KEY);
  if (!raw) return undefined;
  try {
    const parsed = GuestCredentials.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : undefined;
  } catch {
    return undefined;
  }
}

export function saveGuestCredentials(creds: GuestCredentials): void {
  store()?.setItem(KEY, JSON.stringify(creds));
}

export function clearGuestCredentials(): void {
  store()?.removeItem(KEY);
}

/** Creates the guest, signs in silently and remembers the secret. The caller refreshes the session. */
export async function startAsGuest(displayName: string): Promise<GuestCredentials> {
  const creds = await api.post<GuestCredentials>('/public/guest', { displayName });
  const r = await signIn({ username: creds.username, password: creds.password });
  if (!r.isSignedIn) throw new Error(`Unexpected sign-in step: ${r.nextStep.signInStep}`);
  saveGuestCredentials(creds);
  return creds;
}

/** Silent re-sign-in when the stored tokens are gone. Forgets credentials the pool rejects. */
export async function restoreGuestSession(): Promise<boolean> {
  const creds = loadGuestCredentials();
  if (!creds) return false;
  try {
    const r = await signIn({ username: creds.username, password: creds.password });
    return r.isSignedIn;
  } catch (e) {
    const name = errorName(e);
    if (name === 'UserNotFoundException' || name === 'NotAuthorizedException') clearGuestCredentials();
    return false;
  }
}

/** After an email is attached and verified, the pool signs the user in by that email instead. */
export function rememberGuestEmail(email: string): void {
  const creds = loadGuestCredentials();
  if (creds) saveGuestCredentials({ ...creds, username: email });
}
