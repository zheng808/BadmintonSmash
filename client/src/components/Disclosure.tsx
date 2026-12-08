import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Icon } from '@/components/Icon';
import { Tappable } from '@/components/Tappable';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/** Collapsible form section ("高级选项"), collapsed by default. */
export function Disclosure({ title, hint, defaultOpen = false, forceOpen = false, children }: { title: string; hint?: string; defaultOpen?: boolean; /** Keeps the section open, e.g. while a field inside has an error. */ forceOpen?: boolean; children: ReactNode }) {
  const theme = useTheme();
  const [opened, setOpen] = useState(defaultOpen);
  const open = opened || forceOpen;
  return (
    <View style={styles.wrap}>
      <Tappable onPress={() => setOpen((v) => !v)} accessibilityLabel={title} accessibilityState={{ expanded: open }} pressScale={false} style={[styles.head, { backgroundColor: theme.surfaceAlt }]}>
        <View style={styles.text}>
          <AppText variant="bodyStrong">{title}</AppText>
          {hint && !open ? (
            <AppText variant="caption" numberOfLines={1}>
              {hint}
            </AppText>
          ) : null}
        </View>
        <Icon name={open ? 'chevron-up' : 'chevron-down'} size={20} color={theme.textSecondary} />
      </Tappable>
      {open ? <View style={styles.body}>{children}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Spacing.x4 },
  head: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: Spacing.x3, paddingHorizontal: Spacing.x4, borderRadius: Radius.md },
  text: { flex: 1, gap: 2 },
  body: { gap: Spacing.x4 },
});
