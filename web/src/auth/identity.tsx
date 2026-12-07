import { createContext, useCallback, useContext, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';

import { startAsGuest } from '@/auth/guest';
import { useSession } from '@/auth/session';
import { Banner, Button, Field } from '@/components/ui';
import { useT } from '@/i18n';
import { errorMessage } from '@/lib/errors';

type Ensure = () => Promise<boolean>;
const IdentityContext = createContext<Ensure>(async () => false);

/**
 * Nobody has to log in: the nickname is the identity. Any action that needs a user calls
 * `ensure()`; signed-out visitors get a bottom sheet asking for a nickname, a guest account is
 * created (same flow as the event page), and the action continues. Resolves false if dismissed.
 */
export function IdentityProvider({ children }: { children: ReactNode }) {
  const t = useT();
  const location = useLocation();
  const { session, refresh } = useSession();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const resolver = useRef<((ok: boolean) => void) | undefined>(undefined);
  const sessionRef = useRef(session);
  sessionRef.current = session;

  const ensure = useCallback<Ensure>(() => {
    if (sessionRef.current.status === 'signedIn') return Promise.resolve(true);
    return new Promise<boolean>((resolve) => {
      resolver.current?.(false);
      resolver.current = resolve;
      setError(undefined);
      setOpen(true);
    });
  }, []);

  const finish = (ok: boolean) => {
    setOpen(false);
    setBusy(false);
    const r = resolver.current;
    resolver.current = undefined;
    r?.(ok);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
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
      finish(true);
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  };

  const signInHref = `/sign-in?redirect=${encodeURIComponent(`${location.pathname}${location.search}`)}`;

  return (
    <IdentityContext.Provider value={ensure}>
      {children}
      {open ? (
        <div className="sheet-backdrop" onClick={() => finish(false)} role="presentation">
          <form className="sheet" onClick={(e) => e.stopPropagation()} onSubmit={(e) => void submit(e)} aria-label={t.guest.sheetTitle}>
            <div className="grab" aria-hidden />
            <h2>{t.guest.sheetTitle}</h2>
            {error ? <Banner tone="error">{error}</Banner> : null}
            <Field label={t.guest.title} hint={t.guest.hint}>
              <input className="input" value={name} maxLength={40} autoComplete="nickname" placeholder={t.guest.placeholder} autoFocus onChange={(e) => setName(e.target.value)} disabled={busy} />
            </Field>
            <Button type="submit" block large loading={busy} disabled={name.trim().length < 2}>
              {t.guest.continueBtn}
            </Button>
            <div className="row between">
              <Link to={signInHref} className="btn ghost sm" onClick={() => finish(false)}>
                {t.guest.haveAccount}
              </Link>
              <Button variant="ghost" small onClick={() => finish(false)}>
                {t.common.cancel}
              </Button>
            </div>
          </form>
        </div>
      ) : null}
    </IdentityContext.Provider>
  );
}

export function useEnsureIdentity(): Ensure {
  return useContext(IdentityContext);
}
