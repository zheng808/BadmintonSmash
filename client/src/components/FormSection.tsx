import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Spacing } from '@/constants/theme';

/** Form group: heading plus stacked fields. No box; hierarchy comes from the heading and spacing. */
export function FormSection({ title, children, hint }: { title?: string; children: ReactNode; hint?: string }) {
  return (
    <View style={styles.section}>
      {title ? (
        <View style={styles.head}>
          <AppText variant="heading">{title}</AppText>
          {hint ? <AppText variant="caption">{hint}</AppText> : null}
        </View>
      ) : null}
      <View style={styles.fields}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: Spacing.x3, paddingTop: Spacing.x2 },
  head: { gap: 2 },
  fields: { gap: Spacing.x4 },
});
