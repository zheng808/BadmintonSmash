import { useCallback } from 'react';

import { describeAuthError } from '@/auth/auth';
import { startAsGuest } from '@/auth/guest';
import { useSession } from '@/auth/session';
import { useDialog } from '@/components/Dialog';
import { useT } from '@/i18n';

/**
 * Identity on demand (nickname-first). Call `ensure()` before any action that needs a user:
 * signed in → true immediately; signed out → nickname prompt, guest account created and signed in
 * silently (ACC-12), then true; false when the person cancels or the nickname is invalid.
 * Pass a nickname to skip the prompt (the event page's inline join card).
 */
export function useEnsureIdentity(): (presetNickname?: string) => Promise<boolean> {
  const { session, refresh } = useSession();
  const dialog = useDialog();
  const t = useT();

  return useCallback(
    async (presetNickname?: string): Promise<boolean> => {
      if (session.status === 'signedIn') return true;
      let name = presetNickname?.trim();
      if (!name) {
        const typed = await dialog.prompt({ title: t.guest.title, message: t.guest.promptHint, placeholder: t.guest.placeholder, confirmLabel: t.common.confirm });
        name = typed?.trim();
      }
      if (!name) return false;
      if (name.length < 2 || name.length > 40) {
        await dialog.alert(t.guest.title, t.guest.invalidName);
        return false;
      }
      try {
        await startAsGuest(name);
        await refresh();
        return true;
      } catch (e) {
        await dialog.alert(t.common.somethingWrong, describeAuthError(e));
        return false;
      }
    },
    [session.status, refresh, dialog, t],
  );
}
