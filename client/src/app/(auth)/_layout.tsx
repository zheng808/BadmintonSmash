import { Stack } from 'expo-router';

import { LanguageToggle } from '@/components/LanguageToggle';
import { useTheme } from '@/hooks/use-theme';

export default function AuthLayout() {
  const theme = useTheme();
  return (
    <Stack
      screenOptions={{
        headerTitle: '',
        headerShadowVisible: false,
        headerStyle: { backgroundColor: theme.bg },
        headerTintColor: theme.text,
        headerBackButtonDisplayMode: 'minimal',
        headerRight: () => <LanguageToggle />,
        contentStyle: { backgroundColor: theme.bg },
      }}
    />
  );
}
