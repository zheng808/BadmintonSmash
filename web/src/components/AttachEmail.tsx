import type { Profile } from '@badmintonsmash/shared';
import { useQueryClient } from '@tanstack/react-query';
import { confirmUserAttribute, sendUserAttributeVerificationCode, updateUserAttribute } from 'aws-amplify/auth';
import { useState, type FormEvent } from 'react';

import { api } from '@/api/client';
import { keys } from '@/api/hooks';
import { authErrorKey } from '@/auth/auth';
import { rememberGuestEmail } from '@/auth/guest';
import { useToast } from '@/components/Toast';
import { Banner, Button, Field } from '@/components/ui';
import { useT } from '@/i18n';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function errorName(e: unknown): string {
  return e && typeof e === 'object' && 'name' in e ? String((e as { name: unknown }).name) : '';
}

/**
 * Guest upgrade (ACC-12): verify an email with the pool, then copy it onto the profile. From then
 * on the person can sign in with a one-time code on any device and receives email notifications.
 */
export function AttachEmail() {
  const t = useT();
  const toast = useToast();
  const qc = useQueryClient();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [error, setError] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const cleanEmail = email.trim().toLowerCase();

  const describe = (e: unknown) => (errorName(e) === 'AliasExistsException' ? t.guest.emailTaken : t.auth.errors[authErrorKey(e)]);

  const finish = async () => {
    const profile = await api.post<Profile>('/me/sync-email');
    rememberGuestEmail(cleanEmail);
    qc.setQueryData(keys.me, profile);
    toast(t.guest.attached);
  };

  const start = async (e: FormEvent) => {
    e.preventDefault();
    if (!EMAIL_RE.test(cleanEmail)) {
      setError(t.auth.errors.invalidEmail);
      return;
    }
    setBusy(true);
    setError(undefined);
    try {
      const out = await updateUserAttribute({ userAttribute: { attributeKey: 'email', value: cleanEmail } });
      if (out.nextStep.updateAttributeStep === 'CONFIRM_ATTRIBUTE_WITH_CODE') setStep('code');
      else await finish();
    } catch (err) {
      setError(describe(err));
    } finally {
      setBusy(false);
    }
  };

  const confirm = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(undefined);
    try {
      await confirmUserAttribute({ userAttributeKey: 'email', confirmationCode: code.trim() });
      await finish();
    } catch (err) {
      setError(describe(err));
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    setError(undefined);
    try {
      await sendUserAttributeVerificationCode({ userAttributeKey: 'email' });
      toast(t.auth.codeSent);
    } catch (err) {
      setError(describe(err));
    }
  };

  return (
    <form className="card" id="attach-email" onSubmit={step === 'email' ? start : confirm} noValidate>
      <div className="title">{t.guest.bannerTitle}</div>
      <div className="muted small">{step === 'email' ? t.guest.bannerBody : t.auth.codeHintSignin(cleanEmail)}</div>
      {error ? <Banner tone="error">{error}</Banner> : null}
      {step === 'email' ? (
        <>
          <Field label={t.auth.email} hint={t.guest.attachHint}>
            <input className="input" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" value={email} onChange={(e) => setEmail(e.target.value)} disabled={busy} />
          </Field>
          <Button type="submit" block loading={busy} disabled={!email.trim()}>
            {t.guest.attachCta}
          </Button>
        </>
      ) : (
        <>
          <Field label={t.auth.code}>
            <input className="input" inputMode="numeric" autoComplete="one-time-code" maxLength={8} value={code} onChange={(e) => setCode(e.target.value)} autoFocus />
          </Field>
          <Button type="submit" block loading={busy} disabled={code.trim().length < 4}>
            {t.auth.continueBtn}
          </Button>
          <div className="row">
            <Button variant="ghost" small onClick={() => void resend()} disabled={busy}>
              {t.auth.resendCode}
            </Button>
            <Button variant="ghost" small onClick={() => setStep('email')} disabled={busy}>
              {t.auth.useAnotherEmail}
            </Button>
          </div>
        </>
      )}
    </form>
  );
}
