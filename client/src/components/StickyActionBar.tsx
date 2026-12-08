import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/AppText';
import { Elevation, MaxContentWidth, Spacing } from '@/constants/theme';
import { useResponsive } from '@/hooks/use-responsive';
import { useTheme } from '@/hooks/use-theme';

interface StickyActionBarProps {
  /** Helper text on the left ("还有 3 个名额"), or any node. */
  helper?: string | ReactNode;
  /** Usually one primary Button; omit for a status-only bar (e.g. a removed player). */
  children?: ReactNode;
  /** Secondary caption under the helper. */
  caption?: string;
}

/** Safe-area-aware bottom bar: helper text left, primary action right, top shadow. Pair with Screen bottomInset. */
export function StickyActionBar({ helper, caption, children }: StickyActionBarProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { gutter } = useResponsive();
  return (
    <View
      style={[styles.bar, { backgroundColor: theme.surface, borderTopColor: theme.border, paddingBottom: Math.max(insets.bottom, Spacing.x3), paddingHorizontal: gutter }, Elevation.sheet]}
      accessibilityRole="toolbar">
      <View style={styles.inner}>
        {helper !== undefined ? (
          <View style={styles.helper}>
            {typeof helper === 'string' ? (
              <AppText variant="bodyStrong" numberOfLines={2}>
                {helper}
              </AppText>
            ) : (
              helper
            )}
            {caption ? (
              <AppText variant="caption" numberOfLines={1}>
                {caption}
              </AppText>
            ) : null}
          </View>
        ) : null}
        {children ? <View style={[styles.action, helper === undefined && styles.actionFull]}>{children}</View> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { position: 'absolute', left: 0, right: 0, bottom: 0, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: Spacing.x3 },
  inner: { width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: Spacing.x3 },
  helper: { flex: 1, gap: 2 },
  action: { minWidth: 140 },
  actionFull: { flex: 1 },
});
