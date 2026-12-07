import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { Icon, type IconName } from '@/components/Icon';
import { FontFamily, Radius, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type PillVariant =
  | 'confirmed' // 已报名
  | 'waitlist' // 候补 #n
  | 'full' // 已满
  | 'cancelled' // 已取消
  | 'unpaid' // 待付款
  | 'paid' // 已付
  | 'waived' // 已免
  | 'level' // 初级/中级/高级
  | 'neutral'
  | 'info'
  | 'warning'
  | 'danger'
  | 'success'
  | 'primary';

interface PillProps {
  label: string;
  variant?: PillVariant;
  icon?: IconName;
  style?: StyleProp<ViewStyle>;
  small?: boolean;
}

/** 28 pt status pill. Colour is never the only signal: the label always carries the meaning. */
export function Pill({ label, variant = 'neutral', icon, style, small }: PillProps) {
  const theme = useTheme();
  const colors = {
    confirmed: { bg: theme.primarySoft, fg: theme.primary },
    paid: { bg: theme.primarySoft, fg: theme.primary },
    success: { bg: theme.primarySoft, fg: theme.primary },
    waitlist: { bg: theme.warningSoft, fg: theme.warning },
    unpaid: { bg: theme.warningSoft, fg: theme.warning },
    warning: { bg: theme.warningSoft, fg: theme.warning },
    full: { bg: theme.surfaceAlt, fg: theme.textSecondary },
    waived: { bg: theme.surfaceAlt, fg: theme.textSecondary },
    neutral: { bg: theme.surfaceAlt, fg: theme.textSecondary },
    cancelled: { bg: theme.dangerSoft, fg: theme.danger },
    danger: { bg: theme.dangerSoft, fg: theme.danger },
    level: { bg: theme.accentSoft, fg: theme.accent },
    info: { bg: theme.accentSoft, fg: theme.accent },
    primary: { bg: theme.primary, fg: theme.onPrimary },
  }[variant];
  return (
    <View style={[styles.pill, small && styles.small, { backgroundColor: colors.bg }, style]} accessibilityRole="text" accessibilityLabel={label}>
      {icon ? <Icon name={icon} size={small ? 12 : 14} color={colors.fg} /> : null}
      <Text style={[Type.label, small && styles.smallText, { color: colors.fg, fontFamily: FontFamily }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: { height: 28, paddingHorizontal: Spacing.x3, borderRadius: Radius.pill, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: Spacing.x1 },
  small: { height: 22, paddingHorizontal: Spacing.x2 },
  smallText: { fontSize: 12, lineHeight: 16 },
});
