import '@/polyfills';

import { QueryClientProvider } from '@tanstack/react-query';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider, useGlobalSearchParams, useRootNavigationState, useRouter, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';

import { queryClient } from '@/api/query-client';
import { SessionProvider, useSession } from '@/auth/session';
import { DialogProvider } from '@/components/Dialog';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { LanguageToggle } from '@/components/LanguageToggle';
import { FontFamily } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useTheme } from '@/hooks/use-theme';
import { initLocale, useT } from '@/i18n';

SplashScreen.preventAutoHideAsync().catch(() => undefined);

export default function RootLayout() {
  return (
    <QueryClientProvider client={queryClient}>
      <SessionProvider>
        <DialogProvider>
          <RootNavigator />
        </DialogProvider>
      </SessionProvider>
    </QueryClientProvider>
  );
}

function safeRedirect(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  return value.startsWith('/') && !value.startsWith('//') ? value : undefined;
}

function RootNavigator() {
  const scheme = useColorScheme();
  const theme = useTheme();
  const t = useT();
  const { session } = useSession();
  const segments = useSegments();
  const router = useRouter();
  const navState = useRootNavigationState();
  const params = useGlobalSearchParams<{ redirect?: string }>();

  useEffect(() => {
    void initLocale();
  }, []);

  useEffect(() => {
    if (session.status !== 'loading') SplashScreen.hideAsync().catch(() => undefined);
  }, [session.status]);

  // Nickname-first: signed-out visitors may open every screen; identity is requested on demand
  // (useEnsureIdentity). Only signed-in users are moved off the auth screens.
  useEffect(() => {
    if (session.status === 'loading' || !navState?.key) return;
    const segs = segments as string[];
    const inAuth = segs[0] === '(auth)';
    if (session.status === 'signedIn' && inAuth) {
      const target = safeRedirect(params.redirect) ?? '/';
      router.replace(target as never);
    }
  }, [session.status, segments, navState?.key, router, params.redirect]);

  const navTheme = scheme === 'dark' ? DarkTheme : DefaultTheme;
  return (
    <ThemeProvider
      value={{
        ...navTheme,
        colors: { ...navTheme.colors, primary: theme.primary, background: theme.bg, card: theme.surface, text: theme.text, border: theme.border },
      }}>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <ErrorBoundary>
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: theme.bg },
          headerTintColor: theme.text,
          headerTitleStyle: { fontSize: 17, fontWeight: '600', fontFamily: FontFamily },
          headerShadowVisible: false,
          headerBackButtonDisplayMode: 'minimal',
          headerRight: () => <LanguageToggle />,
          contentStyle: { backgroundColor: theme.bg },
        }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="(auth)" options={{ headerShown: false }} />
        <Stack.Screen name="events/new" options={{ title: t.form.newEvent, presentation: 'modal' }} />
        <Stack.Screen name="e/[id]" options={{ headerShown: false }} />
        <Stack.Screen name="attach-email" options={{ title: t.guest.attachTitle, presentation: 'modal' }} />
        <Stack.Screen name="+not-found" options={{ title: t.common.notFoundTitle }} />
      </Stack>
      </ErrorBoundary>
    </ThemeProvider>
  );
}
