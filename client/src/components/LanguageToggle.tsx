import type { Locale } from '@badmintonsmash/shared';
import { useState } from 'react';
import { StyleSheet, Text, type StyleProp, type ViewStyle } from 'react-native';

import { useMe, useUpdateMe } from '@/api/hooks';
import { useSession } from '@/auth/session';
import { Tappable } from '@/components/Tappable';
import { FontFamily, HitSize, Radius, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { setLocale, useLocale, useT } from '@/i18n';

/**
 * Always-visible language switch. The label is the language you would switch TO.
 * Persists locally; mirrors to the profile when signed in (same call as the Profile screen).
 */
export function LanguageToggle({ style }: { style?: StyleProp<ViewStyle> }) {
  const theme = useTheme();
  const t = useT();
  const locale = useLocale();
  const { session } = useSession();
  const me = useMe();
  const update = useUpdateMe();
  const [hovered, setHovered] = useState(false);
  const [pressed, setPressed] = useState(false);
  const next: Locale = locale === 'zh-CN' ? 'en' : 'zh-CN';

  const onPress = () => {
    void setLocale(next);
    if (session.status === 'signedIn' && me.data) {
      update.mutate({ displayName: me.data.displayName, locale: next, paymentHandles: me.data.paymentHandles });
    }
  };

  return (
    <Tappable
      accessibilityLabel={t.nav.language}
      accessibilityRole="button"
      onPress={onPress}
      pressScale={false}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      style={[styles.hit, style]}>
      <Text style={[styles.pill, Type.label, { color: theme.text, fontFamily: FontFamily, backgroundColor: hovered || pressed ? theme.surfaceAlt : 'transparent' }]}>{locale === 'zh-CN' ? 'EN' : '中文'}</Text>
    </Tappable>
  );
}

const styles = StyleSheet.create({
  hit: { minHeight: HitSize, minWidth: HitSize, alignItems: 'center', justifyContent: 'center', paddingHorizontal: Spacing.x1 },
  pill: { paddingHorizontal: Spacing.x3, paddingVertical: Spacing.x1 + 2, borderRadius: Radius.pill, overflow: 'hidden' },
});
