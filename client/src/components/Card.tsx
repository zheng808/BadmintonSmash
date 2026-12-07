import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { Tappable } from '@/components/Tappable';
import { Elevation, Radius, Spacing } from '@/constants/theme';
import { useScheme, useTheme } from '@/hooks/use-theme';

interface CardProps {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  accessibilityLabel?: string;
  /** accent-tinted card for nudges. */
  tone?: 'surface' | 'accent' | 'primary';
}

/** Flat surface, radius md, hairline border; light mode adds a 1 px soft shadow. */
export function Card({ children, style, onPress, accessibilityLabel, tone = 'surface' }: CardProps) {
  const theme = useTheme();
  const scheme = useScheme();
  const bg = tone === 'accent' ? theme.accentSoft : tone === 'primary' ? theme.primarySoft : theme.surface;
  const border = tone === 'surface' ? theme.border : bg;
  const base: StyleProp<ViewStyle> = [styles.card, { backgroundColor: bg, borderColor: border }, tone === 'surface' && Elevation.card(scheme), style];
  if (onPress) {
    return (
      <Tappable onPress={onPress} accessibilityLabel={accessibilityLabel} style={base}>
        {children}
      </Tappable>
    );
  }
  return <View style={base}>{children}</View>;
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: Radius.md, padding: Spacing.x4, gap: Spacing.x3 },
});
