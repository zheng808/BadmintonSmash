import { GuestCredentials } from '@badmintonsmash/shared';
import { signIn as amplifySignIn } from 'aws-amplify/auth';

import { api } from '@/api/client';
import { secureKeyValueStorage } from '@/auth/storage';

/**
 * Nickname-only accounts (ACC-12). The API creates a real pool user with a random permanent
 * password; this module keeps that secret in the device keychain (SecureStore, AsyncStorage on
 * web) so the guest can be signed back in silently when the session expires.
 */
const KEY = 'auth:guest';

function errorName(e: unknown): string {
  return e && typeof e === 'object' && 'name' in e ? String((e as { name: unknown }).name) : '';
}

export async function loadGuestCredentials(): Promise<GuestCredentials | undefined> {
  const raw = await secureKeyValueStorage.getItem(KEY);
  if (!raw) return undefined;
  try {
    const parsed = GuestCredentials.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : undefined;
  } catch {
    return undefined;
  }
}

export async function saveGuestCredentials(creds: GuestCredentials): Promise<void> {
  await secureKeyValueStorage.setItem(KEY, JSON.stringify(creds));
}

export async function clearGuestCredentials(): Promise<void> {
  await secureKeyValueStorage.removeItem(KEY);
}

/** Creates the guest, signs in silently and remembers the secret. The caller refreshes the session. */
export async function startAsGuest(displayName: string): Promise<GuestCredentials> {
  const creds = await api.post<GuestCredentials>('/public/guest', { displayName });
  const r = await amplifySignIn({ username: creds.username, password: creds.password });
  if (!r.isSignedIn) throw new Error(`Unexpected sign-in step: ${r.nextStep.signInStep}`);
  await saveGuestCredentials(creds);
  return creds;
}

/**
 * Silent re-sign-in for a guest whose tokens are gone (refresh token expired, storage cleared by
 * the OS). Returns false when there is nothing to restore; forgets credentials the pool rejects.
 */
export async function restoreGuestSession(): Promise<boolean> {
  const creds = await loadGuestCredentials();
  if (!creds) return false;
  try {
    const r = await amplifySignIn({ username: creds.username, password: creds.password });
    return r.isSignedIn;
  } catch (e) {
    const name = errorName(e);
    if (name === 'UserNotFoundException' || name === 'NotAuthorizedException') await clearGuestCredentials();
    return false;
  }
}

/** After an email is attached and verified, the pool signs the user in by that email instead. */
export async function rememberGuestEmail(email: string): Promise<void> {
  const creds = await loadGuestCredentials();
  if (creds) await saveGuestCredentials({ ...creds, username: email });
}
