import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { oauthEnabled } from '@/auth/amplify';
import { describeAuthError, isWeChatBrowser, requestCode, signInWithGoogle, type CodeMode } from '@/auth/auth';
import { pendingDisplayName } from '@/auth/dev';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { ErrorBanner } from '@/components/ErrorBanner';
import { Icon } from '@/components/Icon';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/TextField';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useT } from '@/i18n';

export default function SignInScreen() {
  const t = useT();
  const theme = useTheme();
  const params = useLocalSearchParams<{ redirect?: string; email?: string }>();
  const [email, setEmail] = useState(params.email ?? '');
  const [displayName, setDisplayName] = useState('');
  const [mode, setMode] = useState<CodeMode | undefined>();
  const [error, setError] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const inWeChat = isWeChatBrowser();
  const currentUrl = (globalThis as { location?: { href?: string } }).location?.href;
  const cleanEmail = email.trim().toLowerCase();

  const goToCode = (m: CodeMode) =>
    router.push({ pathname: '/(auth)/verify', params: { email: cleanEmail, mode: m, redirect: params.redirect ?? '' } });

  const sendCode = async () => {
    setError(undefined);
    setBusy(true);
    try {
      const m = await requestCode(cleanEmail);
      if (m === 'signin') {
        goToCode('signin');
        return;
      }
      setMode('signup'); // ask for a display name before entering the code
    } catch (e) {
      setError(describeAuthError(e));
    } finally {
      setBusy(false);
    }
  };

  const continueSignup = async () => {
    await pendingDisplayName.set(displayName.trim());
    goToCode('signup');
  };

  return (
    <Screen>
      <View style={styles.hero}>
        <View style={[styles.logo, { backgroundColor: theme.primarySoft }]}>
          <Icon name="tennisball-outline" size={28} color={theme.primary} />
        </View>
        <AppText variant="title">{t.appName}</AppText>
        <AppText variant="secondary">{t.auth.welcomeHint}</AppText>
      </View>
      {error ? <ErrorBanner message={error} /> : null}
      <TextField
        label={t.auth.email}
        value={email}
        onChangeText={(v) => {
          setEmail(v);
          setMode(undefined);
        }}
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        textContentType="emailAddress"
        onSubmitEditing={() => void sendCode()}
        editable={!busy}
      />
      {mode === 'signup' ? (
        <>
          <AppText variant="secondary">{t.auth.newAccountHint}</AppText>
          <TextField label={t.auth.displayName} value={displayName} onChangeText={setDisplayName} autoComplete="name" maxLength={40} autoFocus />
          <Button title={t.auth.continue} fullWidth onPress={() => void continueSignup()} disabled={displayName.trim().length < 2} />
        </>
      ) : (
        <Button title={t.auth.sendCode} fullWidth onPress={() => void sendCode()} loading={busy} disabled={!/^\S+@\S+\.\S+$/.test(cleanEmail)} />
      )}

      {oauthEnabled && !inWeChat ? (
        <>
          <AppText variant="caption" align="center">
            {t.auth.or}
          </AppText>
          <Button title={t.auth.google} variant="tonal" fullWidth icon="logo-google" onPress={() => void signInWithGoogle().catch((e) => setError(describeAuthError(e)))} />
        </>
      ) : null}
      {oauthEnabled && inWeChat ? (
        <ErrorBanner
          tone="info"
          message={`请在 Safari 或 Chrome 中打开此页面以使用 Google 登录。\nOpen this page in Safari or Chrome to sign in with Google.${currentUrl ? `\n${currentUrl}` : ''}`}
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { paddingTop: Spacing.x6, paddingBottom: Spacing.x2, gap: Spacing.x2 },
  logo: { width: 56, height: 56, borderRadius: Radius.lg, alignItems: 'center', justifyContent: 'center', marginBottom: Spacing.x1 },
});
