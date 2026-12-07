import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Icon, type IconName } from '@/components/Icon';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/** Icon, one sentence, one button. */
export function EmptyState({ title, body, icon = 'tennisball-outline', actionTitle, onAction }: { title: string; body?: string; icon?: IconName; actionTitle?: string; onAction?: () => void }) {
  const theme = useTheme();
  return (
    <View style={styles.wrap}>
      <View style={[styles.iconWrap, { backgroundColor: theme.surfaceAlt }]}>
        <Icon name={icon} size={28} color={theme.textSecondary} />
      </View>
      <AppText variant="heading" align="center">
        {title}
      </AppText>
      {body ? (
        <AppText variant="secondary" align="center">
          {body}
        </AppText>
      ) : null}
      {actionTitle && onAction ? <Button title={actionTitle} onPress={onAction} variant="tonal" /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingVertical: Spacing.x10, paddingHorizontal: Spacing.x6, alignItems: 'center', gap: Spacing.x3 },
  iconWrap: { width: 64, height: 64, borderRadius: Radius.xl, alignItems: 'center', justifyContent: 'center', marginBottom: Spacing.x1 },
});
