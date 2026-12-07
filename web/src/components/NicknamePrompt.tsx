import type { Profile } from '@badmintonsmash/shared';
import { fetchAuthSession } from 'aws-amplify/auth';
import { useEffect, useState, type FormEvent } from 'react';

import { useMe, useUpdateProfile } from '@/api/hooks';
import { useSession } from '@/auth/session';
import { useToast } from '@/components/Toast';
import { Button } from '@/components/ui';
import { env } from '@/env';
import { useT } from '@/i18n';
import { errorMessage } from '@/lib/errors';

const DISMISS_KEY = 'nickname-prompt:dismissed';

function compact(s: string): string {
  return s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
}

/** True while the display name is still the automatic one derived from the email address. */
export function hasDefaultName(p: Profile): boolean {
  if (!p.email) return false; // guests chose their nickname explicitly
  const local = p.email.split('@')[0] ?? '';
  return compact(p.displayName) === compact(local);
}

/** Google gives us a first name in the id token; email-code users have nothing to prefill. */
async function suggestedName(): Promise<string> {
  if (env.devAuth) return '';
  try {
    const session = await fetchAuthSession();
    const claims = session.tokens?.idToken?.payload ?? {};
    const given = claims.given_name ?? claims.name;
    return typeof given === 'string' ? given.trim().split(/\s+/)[0] ?? '' : '';
  } catch {
    return '';
  }
}

/** One-line "what should we call you?" card, shown until the person picks a nickname or dismisses it for this visit. */
export function NicknamePrompt() {
  const t = useT();
  const toast = useToast();
  const { session } = useSession();
  const me = useMe();
  const update = useUpdateProfile();
  const [value, setValue] = useState('');
  const [dismissed, setDismissed] = useState(() => sessionStorage.getItem(DISMISS_KEY) === '1');
  const needs = session.status === 'signedIn' && !!me.data && hasDefaultName(me.data);

  useEffect(() => {
    if (!needs) return;
    void suggestedName().then((name) => {
      if (name) setValue((prev) => prev || name);
    });
  }, [needs]);

  if (!needs || dismissed) return null;

  const save = (e: FormEvent) => {
    e.preventDefault();
    const name = value.trim();
    if (name.length < 2) return;
    update.mutate({ displayName: name }, { onSuccess: () => toast(t.nickname.saved) });
  };

  const later = () => {
    sessionStorage.setItem(DISMISS_KEY, '1');
    setDismissed(true);
  };

  return (
    <form className="card" onSubmit={save}>
      <div className="title">{t.nickname.title}</div>
      <div className="muted small">{t.nickname.hint}</div>
      {update.error ? <div className="banner error">{errorMessage(update.error)}</div> : null}
      <div className="row">
        <input className="input grow" value={value} maxLength={40} autoComplete="nickname" placeholder={t.nickname.placeholder} onChange={(e) => setValue(e.target.value)} />
        <Button type="submit" small loading={update.isPending} disabled={value.trim().length < 2}>
          {t.common.save}
        </Button>
        <Button variant="ghost" small onClick={later}>
          {t.nickname.later}
        </Button>
      </div>
    </form>
  );
}
