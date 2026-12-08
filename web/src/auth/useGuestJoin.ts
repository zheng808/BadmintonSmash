import { evaluateJoin, type EventPublic } from '@badmintonsmash/shared';
import { useState, type FormEvent } from 'react';

import { useJoin } from '@/api/hooks';
import { startAsGuest } from '@/auth/guest';
import { useSession } from '@/auth/session';
import { useToast } from '@/components/Toast';
import { useT } from '@/i18n';
import { errorMessage } from '@/lib/errors';

/**
 * Nickname-only join for signed-out visitors (ACC-12): creates a guest account behind the scenes,
 * refreshes the session, then joins. Shared by the inline card and the sticky bottom bar.
 */
export function useGuestJoin(event: EventPublic) {
  const t = useT();
  const toast = useToast();
  const { refresh } = useSession();
  const join = useJoin(event.eventId);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const ev = evaluateJoin(event);
  const signInHref = `/sign-in?redirect=${encodeURIComponent(`/e/${event.eventId}`)}`;

  const submit = async (e?: FormEvent) => {
    e?.preventDefault();
    const clean = name.trim();
    if (clean.length < 2 || clean.length > 40) {
      setError(t.guest.invalidName);
      return;
    }
    setBusy(true);
    setError(undefined);
    try {
      await startAsGuest(clean);
      await refresh();
      const r = await join.mutateAsync({});
      toast(r.position ? t.event.youAreWaitlisted(r.position) : t.event.youAreIn);
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  };

  return {
    name,
    setName,
    busy,
    error,
    canJoin: ev.canJoin,
    cannotJoinReason: ev.reason === 'signup_not_open_yet' ? t.event.signupNotOpenYet : ev.reason === 'signup_window_closed' ? t.event.signupWindowClosed : t.event.cannotJoin,
    wouldWaitlist: ev.wouldWaitlist,
    submit,
    signInHref,
  };
}

export type GuestJoinState = ReturnType<typeof useGuestJoin>;
