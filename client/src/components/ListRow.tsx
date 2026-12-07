import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Icon, type IconName } from '@/components/Icon';
import { Tappable } from '@/components/Tappable';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

interface ListRowProps {
  title: string;
  subtitle?: string;
  /** Icon name or any node (e.g. an Avatar). */
  leading?: IconName | ReactNode;
  trailing?: ReactNode;
  chevron?: boolean;
  onPress?: () => void;
  onLongPress?: () => void;
  destructive?: boolean;
  accessibilityLabel?: string;
  /** Row inside a grouped card: draws a hairline on top. */
  divider?: boolean;
  /** Extra node under the title row (e.g. pills). */
  below?: ReactNode;
}

/** 56 pt row with leading icon/avatar, title + subtitle, trailing content and an optional chevron. */
export function ListRow({ title, subtitle, leading, trailing, chevron, onPress, onLongPress, destructive, accessibilityLabel, divider, below }: ListRowProps) {
  const theme = useTheme();
  const leadingNode =
    typeof leading === 'string' ? (
      <View style={[styles.iconWrap, { backgroundColor: theme.surfaceAlt }]}>
        <Icon name={leading as IconName} size={20} color={destructive ? theme.danger : theme.text} />
      </View>
    ) : (
      leading
    );
  const content = (
    <View style={[styles.row, divider && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border }]}>
      {leadingNode ? <View style={styles.leading}>{leadingNode}</View> : null}
      <View style={styles.text}>
        <AppText variant="bodyStrong" color={destructive ? 'danger' : 'text'} numberOfLines={2}>
          {title}
        </AppText>
        {subtitle ? (
          <AppText variant="caption" numberOfLines={2}>
            {subtitle}
          </AppText>
        ) : null}
        {below}
      </View>
      {trailing ? <View style={styles.trailing}>{trailing}</View> : null}
      {chevron ? <Icon name="chevron-forward" size={18} color={theme.textTertiary} /> : null}
    </View>
  );
  if (!onPress) return content;
  return (
    <Tappable onPress={onPress} onLongPress={onLongPress} accessibilityLabel={accessibilityLabel ?? title} pressScale={false} style={styles.tappable}>
      {content}
    </Tappable>
  );
}

const styles = StyleSheet.create({
  tappable: { borderRadius: Radius.sm },
  row: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: Spacing.x3, paddingVertical: Spacing.x2 },
  leading: { alignItems: 'center', justifyContent: 'center' },
  iconWrap: { width: 36, height: 36, borderRadius: Radius.sm, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, gap: 2 },
  trailing: { alignItems: 'flex-end', justifyContent: 'center', gap: Spacing.x1 },
});
