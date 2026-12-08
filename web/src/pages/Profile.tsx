import { UpdateProfileInput, isGuestProfile, type PaymentHandles, type Profile, type SkillLevel } from '@badmintonsmash/shared';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';

import { useDeleteMe, useEvents, useMe, useUpdateProfile } from '@/api/hooks';
import { startAsGuest } from '@/auth/guest';
import { useSession } from '@/auth/session';
import { Avatar } from '@/components/Avatar';
import { AttachEmail } from '@/components/AttachEmail';
import { useConfirm } from '@/components/ConfirmDialog';
import { IconChevronDown } from '@/components/Icons';
import { useToast } from '@/components/Toast';
import { Banner, Button, Card, Check, Field, Spinner } from '@/components/ui';
import { LOCALE_LABELS, profileLocale, setLocale, useLocale, useT, type UiLocale } from '@/i18n';
import { errorMessage, issuesToFieldErrors } from '@/lib/errors';
import { useDocumentTitle } from '@/lib/title';

const PRIMARY_HANDLES: (keyof PaymentHandles)[] = ['etransfer', 'wechat'];
const MORE_HANDLES: (keyof PaymentHandles)[] = ['alipay', 'paypal', 'venmo', 'zelle', 'other'];
const HANDLE_KEYS: (keyof PaymentHandles)[] = [...PRIMARY_HANDLES, ...MORE_HANDLES];

interface FormState {
  displayName: string;
  phone: string;
  handles: Record<keyof PaymentHandles, string>;
  emailNonEssential: boolean;
  skillLevel: SkillLevel | '';
}

function fromProfile(p: Profile): FormState {
  const handles = Object.fromEntries(HANDLE_KEYS.map((k) => [k, p.paymentHandles[k] ?? ''])) as Record<keyof PaymentHandles, string>;
  return { displayName: p.displayName, phone: p.phone ?? '', handles, emailNonEssential: p.notificationPrefs.emailNonEssential, skillLevel: p.skillLevel ?? '' };
}

export function ProfilePage() {
  const t = useT();
  useDocumentTitle(t.nav.profile);
  const locale = useLocale();
  const toast = useToast();
  const confirm = useConfirm();
  const navigate = useNavigate();
  const { session, signOut, refresh } = useSession();
  const me = useMe();
  const update = useUpdateProfile();
  const del = useDeleteMe();
  const [s, setS] = useState<FormState | undefined>();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [paymentRevealed, setPaymentRevealed] = useState(false);
  const [morePayment, setMorePayment] = useState(false);
  const [guestName, setGuestName] = useState('');
  const [guestBusy, setGuestBusy] = useState(false);
  const [guestError, setGuestError] = useState<string | undefined>();
  const hosting = useEvents('hosting');

  useEffect(() => {
    if (me.data && !s) setS(fromProfile(me.data));
  }, [me.data, s]);

  if (session.status === 'signedOut') {
    const startGuest = async (e: FormEvent) => {
      e.preventDefault();
      const clean = guestName.trim();
      if (clean.length < 2 || clean.length > 40) {
        setGuestError(t.guest.invalidName);
        return;
      }
      setGuestBusy(true);
      setGuestError(undefined);
      try {
        await startAsGuest(clean);
        await refresh();
      } catch (err) {
        setGuestError(errorMessage(err));
        setGuestBusy(false);
      }
    };
    return (
      <div className="stack">
        <h1>{t.profile.title}</h1>
        <form className="card" onSubmit={(e) => void startGuest(e)}>
          <div className="strong">{t.guest.start}</div>
          <div className="muted small">{t.guest.welcomeBody}</div>
          {guestError ? <Banner tone="error">{guestError}</Banner> : null}
          <Field label={t.guest.title} hint={t.guest.hint}>
            <input className="input" value={guestName} maxLength={40} autoComplete="nickname" placeholder={t.guest.placeholder} onChange={(e) => setGuestName(e.target.value)} disabled={guestBusy} />
          </Field>
          <Button type="submit" block loading={guestBusy} disabled={guestName.trim().length < 2}>
            {t.guest.continueBtn}
          </Button>
          <Link to="/sign-in?redirect=%2Fprofile" className="btn ghost sm" style={{ alignSelf: 'flex-start' }}>
            {t.guest.haveAccount}
          </Link>
        </form>
        <Card>
          <Field label={t.profile.language}>
            <select className="input" value={locale} onChange={(e) => changeLocale(e.target.value as UiLocale)}>
              {(Object.keys(LOCALE_LABELS) as UiLocale[]).map((l) => (
                <option key={l} value={l}>
                  {LOCALE_LABELS[l]}
                </option>
              ))}
            </select>
          </Field>
        </Card>
      </div>
    );
  }
  if (me.isPending || !s) return me.error ? <Banner tone="error">{errorMessage(me.error)}</Banner> : <Spinner />;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const handles: PaymentHandles = {};
    for (const k of HANDLE_KEYS) {
      const v = s.handles[k].trim();
      if (v) handles[k] = v;
    }
    const parsed = UpdateProfileInput.safeParse({
      displayName: s.displayName,
      phone: s.phone.trim() || undefined,
      locale: profileLocale(locale),
      paymentHandles: handles,
      notificationPrefs: { emailNonEssential: s.emailNonEssential },
      skillLevel: s.skillLevel || null,
    });
    if (!parsed.success) {
      setErrors(issuesToFieldErrors(parsed.error.issues));
      return;
    }
    setErrors({});
    update.mutate(parsed.data, { onSuccess: () => toast(t.profile.saved) });
  };

  const changeLocale = (next: UiLocale) => {
    setLocale(next);
    if (me.data) update.mutate({ displayName: me.data.displayName, locale: profileLocale(next) });
  };

  const remove = async () => {
    const r = await confirm({ title: t.auth.deleteAccount, body: t.auth.deleteConfirm, confirmLabel: t.auth.deleteAccount, danger: true });
    if (!r.ok) return;
    del.mutate(undefined, {
      onSuccess: () => {
        void signOut().then(() => navigate('/sign-in', { replace: true }));
      },
    });
  };

  const isGuest = !!me.data && isGuestProfile(me.data);
  const hasHandles = HANDLE_KEYS.some((k) => s.handles[k].trim().length > 0);
  const hostsSomething = (hosting.data?.items.length ?? 0) > 0;
  const showPayment = paymentRevealed || hasHandles || hostsSomething;
  // Sign out (or "switch identity"): a guest loses the browser secret, i.e. the account, so say so first; then the signed-out Home, where a new nickname starts a new person.
  const onSignOut = async () => {
    if (isGuest) {
      const r = await confirm({ title: t.auth.signOut, body: t.guest.signOutWarning, confirmLabel: t.auth.signOut, danger: true });
      if (!r.ok) return;
    }
    await signOut();
    navigate('/', { replace: true });
  };

  return (
    <form className="stack" onSubmit={submit}>
      <div className="greeting">
        {me.data ? <Avatar id={me.data.userId} name={me.data.displayName} size="lg" /> : null}
        <div>
          <h1>{me.data?.displayName ?? t.profile.title}</h1>
          {me.data?.email ? <div className="muted small">{t.profile.signedInAs(me.data.email)}</div> : null}
        </div>
      </div>
      {isGuest ? <AttachEmail /> : null}
      {update.error ? <Banner tone="error">{errorMessage(update.error)}</Banner> : null}
      <Card>
        <Field label={t.profile.displayName} error={errors.displayName}>
          <input className="input" value={s.displayName} maxLength={40} onChange={(e) => setS({ ...s, displayName: e.target.value })} />
        </Field>
        <Field label={t.profile.phone} hint={t.profile.phoneHint} optional={t.common.optional} error={errors.phone}>
          <input className="input" type="tel" value={s.phone} maxLength={30} onChange={(e) => setS({ ...s, phone: e.target.value })} />
        </Field>
        <Field label={t.profile.skillLevel}>
          <select className="input" value={s.skillLevel} onChange={(e) => setS({ ...s, skillLevel: e.target.value as SkillLevel | '' })}>
            <option value="">{t.level.notSet}</option>
            <option value="beginner">{t.level.beginner}</option>
            <option value="intermediate">{t.level.intermediate}</option>
            <option value="advanced">{t.level.advanced}</option>
          </select>
        </Field>
        <Field label={t.profile.language}>
          <select className="input" value={locale} onChange={(e) => changeLocale(e.target.value as UiLocale)}>
            {(Object.keys(LOCALE_LABELS) as UiLocale[]).map((l) => (
              <option key={l} value={l}>
                {LOCALE_LABELS[l]}
              </option>
            ))}
          </select>
        </Field>
        <Check label={t.profile.emailNonEssential} checked={s.emailNonEssential} onChange={(v) => setS({ ...s, emailNonEssential: v })} />
      </Card>
      {showPayment ? (
        <Card>
          <h2>{t.profile.paymentHandles}</h2>
          {PRIMARY_HANDLES.map((k) => (
            <Field key={k} label={t.profile[k]} optional={t.common.optional}>
              <input className="input" value={s.handles[k]} maxLength={120} onChange={(e) => setS({ ...s, handles: { ...s.handles, [k]: e.target.value } })} />
            </Field>
          ))}
          <button type="button" className={`section-toggle ${morePayment ? 'open' : ''}`} onClick={() => setMorePayment((v) => !v)} aria-expanded={morePayment}>
            <span>{t.profile.morePayment}</span>
            <IconChevronDown />
          </button>
          {morePayment
            ? MORE_HANDLES.map((k) => (
                <Field key={k} label={t.profile[k]} optional={t.common.optional}>
                  <input className="input" value={s.handles[k]} maxLength={k === 'other' ? 200 : 120} onChange={(e) => setS({ ...s, handles: { ...s.handles, [k]: e.target.value } })} />
                </Field>
              ))
            : null}
        </Card>
      ) : (
        <Button variant="ghost" onClick={() => setPaymentRevealed(true)} style={{ alignSelf: 'flex-start' }}>
          {t.profile.setupPayment}
        </Button>
      )}
      <Button type="submit" block loading={update.isPending}>
        {t.common.save}
      </Button>
      <Button variant="secondary" block onClick={() => void onSignOut()}>
        {t.auth.signOut}
      </Button>
      <Button variant="ghost" block onClick={() => void onSignOut()}>
        {t.profile.switchIdentity}
      </Button>
      <div className="caption muted" style={{ textAlign: 'center' }}>
        {t.profile.switchIdentityHint}
      </div>
      <Button variant="danger" block loading={del.isPending} onClick={() => void remove()}>
        {t.auth.deleteAccount}
      </Button>
      {del.error ? <Banner tone="error">{errorMessage(del.error)}</Banner> : null}
    </form>
  );
}
