import { Stack } from 'expo-router';

import { LanguageToggle } from '@/components/LanguageToggle';
import { FontFamily } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useT } from '@/i18n';

export default function EventLayout() {
  const theme = useTheme();
  const t = useT();
  return (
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
      <Stack.Screen name="index" options={{ title: '' }} />
      <Stack.Screen name="edit" options={{ title: t.form.editEvent }} />
      <Stack.Screen name="roster" options={{ title: t.roster.title }} />
      <Stack.Screen name="settle" options={{ title: t.settle.title }} />
      <Stack.Screen name="share" options={{ title: t.share.title }} />
    </Stack>
  );
}
