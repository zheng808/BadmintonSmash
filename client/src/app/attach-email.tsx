import type { Profile } from '@badmintonsmash/shared';
import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';

import { api } from '@/api/client';
import { keys } from '@/api/keys';
import { attachEmailConfirm, attachEmailStart, describeAuthError, resendAttachEmailCode } from '@/auth/auth';
import { rememberGuestEmail } from '@/auth/guest';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { useDialog } from '@/components/Dialog';
import { ErrorBanner } from '@/components/ErrorBanner';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/TextField';
import { useT } from '@/i18n';

/**
 * Guest upgrade (ACC-12): verify an email with the pool, then copy it onto the profile. From then
 * on the person can sign in with a one-time code on any device and receives email notifications.
 */
export default function AttachEmailScreen() {
  const t = useT();
  const dialog = useDialog();
  const qc = useQueryClient();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [error, setError] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const cleanEmail = email.trim().toLowerCase();

  const finish = async () => {
    const profile = await api.post<Profile>('/me/sync-email');
    await rememberGuestEmail(cleanEmail);
    qc.setQueryData(keys.me, profile);
    dialog.toast(t.guest.attached);
    if (router.canGoBack()) router.back();
    else router.replace('/(tabs)/profile');
  };

  const start = async () => {
    setBusy(true);
    setError(undefined);
    try {
      const next = await attachEmailStart(cleanEmail);
      if (next === 'code') setStep('code');
      else await finish();
    } catch (e) {
      setError(describeAuthError(e));
    } finally {
      setBusy(false);
    }
  };

  const confirm = async () => {
    setBusy(true);
    setError(undefined);
    try {
      await attachEmailConfirm(code.trim());
      await finish();
    } catch (e) {
      setError(describeAuthError(e));
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    setError(undefined);
    try {
      await resendAttachEmailCode();
      dialog.toast(t.auth.codeSentTo(cleanEmail));
    } catch (e) {
      setError(describeAuthError(e));
    }
  };

  return (
    <Screen>
      <AppText variant="title">{t.guest.attachTitle}</AppText>
      <AppText variant="secondary">{step === 'email' ? t.guest.attachHint : t.auth.codeSentTo(cleanEmail)}</AppText>
      {error ? <ErrorBanner message={error} /> : null}
      {step === 'email' ? (
        <>
          <TextField
            label={t.auth.email}
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            textContentType="emailAddress"
            onSubmitEditing={() => void start()}
            editable={!busy}
            autoFocus
          />
          <Button title={t.auth.sendCode} fullWidth onPress={() => void start()} loading={busy} disabled={!/^\S+@\S+\.\S+$/.test(cleanEmail)} />
        </>
      ) : (
        <>
          <AppText variant="caption">{t.auth.verifyHint}</AppText>
          <TextField
            label={t.auth.code}
            value={code}
            onChangeText={setCode}
            keyboardType="number-pad"
            autoComplete="one-time-code"
            textContentType="oneTimeCode"
            maxLength={8}
            autoFocus
            onSubmitEditing={() => void confirm()}
          />
          <Button title={t.auth.continue} fullWidth onPress={() => void confirm()} loading={busy} disabled={code.trim().length < 4} />
          <Button title={t.auth.resendCode} variant="ghost" size="sm" onPress={() => void resend()} disabled={busy} />
          <Button title={t.auth.changeEmail} variant="ghost" size="sm" onPress={() => setStep('email')} disabled={busy} />
        </>
      )}
    </Screen>
  );
}
