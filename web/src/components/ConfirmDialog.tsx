import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

import { Button } from '@/components/ui';
import { useT } from '@/i18n';

export interface ConfirmOptions {
  title: string;
  body?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  /** Optional free-text field (e.g. a cancellation reason); its trimmed value comes back in `value`. */
  input?: { label: string; placeholder?: string; maxLength?: number };
}
export interface ConfirmResult {
  ok: boolean;
  value?: string;
}
type Ask = (opts: ConfirmOptions) => Promise<ConfirmResult>;

const ConfirmContext = createContext<Ask | undefined>(undefined);

/**
 * App-level confirm sheet. Browsers silently suppress window.confirm/prompt after a few dialogs
 * ("prevent this page from creating additional dialogs"), which made host actions look dead; this
 * never gets blocked, is styled like the rest of the app, and can carry a text field.
 */
export function ConfirmProvider({ children }: { children: ReactNode }) {
  const t = useT();
  const [pending, setPending] = useState<{ opts: ConfirmOptions; resolve: (r: ConfirmResult) => void } | null>(null);
  const [value, setValue] = useState('');
  const ask = useCallback<Ask>(
    (opts) =>
      new Promise<ConfirmResult>((resolve) => {
        setValue('');
        setPending((prev) => {
          prev?.resolve({ ok: false }); // a second ask replaces the first
          return { opts, resolve };
        });
      }),
    [],
  );
  const close = (r: ConfirmResult) => {
    pending?.resolve(r);
    setPending(null);
  };
  useEffect(() => {
    if (!pending) return undefined;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close({ ok: false });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pending]);

  return (
    <ConfirmContext.Provider value={ask}>
      {children}
      {pending ? (
        <div className="sheet-backdrop" role="presentation" onClick={() => close({ ok: false })}>
          <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="confirm-title" onClick={(e) => e.stopPropagation()}>
            <div className="grab" />
            <h2 id="confirm-title">{pending.opts.title}</h2>
            {pending.opts.body ? <p className="muted">{pending.opts.body}</p> : null}
            {pending.opts.input ? (
              <label className="field">
                <span className="label">{pending.opts.input.label}</span>
                <input className="input" value={value} autoFocus maxLength={pending.opts.input.maxLength ?? 200} placeholder={pending.opts.input.placeholder} onChange={(e) => setValue(e.target.value)} />
              </label>
            ) : null}
            <div className="row" style={{ justifyContent: 'flex-end' }}>
              <Button variant="secondary" onClick={() => close({ ok: false })}>
                {pending.opts.cancelLabel ?? t.common.cancel}
              </Button>
              <Button variant={pending.opts.danger ? 'danger' : 'primary'} onClick={() => close({ ok: true, value: value.trim() || undefined })} autoFocus={!pending.opts.input}>
                {pending.opts.confirmLabel ?? t.common.confirm}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </ConfirmContext.Provider>
  );
}

export function useConfirm(): Ask {
  const ask = useContext(ConfirmContext);
  if (!ask) throw new Error('useConfirm must be used inside ConfirmProvider');
  return ask;
}
