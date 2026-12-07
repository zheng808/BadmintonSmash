import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/AppText';
import { Spacing } from '@/constants/theme';

/** Large title (24/32) for the first screen of each tab; sits under the status bar. */
export function LargeTitle({ title, subtitle, right, children }: { title: string; subtitle?: string; right?: ReactNode; children?: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.wrap, { paddingTop: insets.top + Spacing.x3 }]}>
      <View style={styles.row}>
        <View style={styles.text}>
          <AppText variant="title" numberOfLines={2}>
            {title}
          </AppText>
          {subtitle ? <AppText variant="caption">{subtitle}</AppText> : null}
        </View>
        {right}
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Spacing.x3, paddingBottom: Spacing.x2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.x3 },
  text: { flex: 1, gap: 2 },
});
