import { ActivityIndicator, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { Icon, type IconName } from '@/components/Icon';
import { Tappable } from '@/components/Tappable';
import { FontFamily, Radius, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/** `secondary` is a legacy alias for `tonal`. */
export type ButtonVariant = 'primary' | 'tonal' | 'ghost' | 'destructive' | 'ghostDestructive' | 'secondary';

interface ButtonProps {
  title: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  loading?: boolean;
  disabled?: boolean;
  /** lg = 52 pt (primary actions, sticky bars), md = 48 pt, sm = 40 pt. */
  size?: 'lg' | 'md' | 'sm';
  icon?: IconName;
  fullWidth?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}

const HEIGHT = { lg: 52, md: 48, sm: 40 } as const;

export function Button({ title, onPress, variant = 'primary', loading, disabled, size, icon, fullWidth, style, accessibilityLabel }: ButtonProps) {
  const theme = useTheme();
  const kind = variant === 'secondary' ? 'tonal' : variant;
  const h = HEIGHT[size ?? (kind === 'primary' ? 'lg' : 'md')];
  const palette = {
    primary: { bg: theme.primary, fg: theme.onPrimary, border: theme.primary },
    tonal: { bg: theme.primarySoft, fg: theme.primary, border: theme.primarySoft },
    ghost: { bg: 'transparent', fg: theme.primary, border: 'transparent' },
    destructive: { bg: theme.dangerSoft, fg: theme.danger, border: theme.dangerSoft },
    ghostDestructive: { bg: 'transparent', fg: theme.danger, border: 'transparent' },
  }[kind];
  const isDisabled = disabled || loading;

  return (
    <Tappable
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ disabled: !!isDisabled, busy: !!loading }}
      onPress={onPress}
      disabled={isDisabled}
      style={[
        styles.base,
        { minHeight: h, backgroundColor: palette.bg, borderColor: palette.border, borderRadius: h >= 52 ? Radius.lg : Radius.sm, paddingHorizontal: size === 'sm' ? Spacing.x3 : Spacing.x5 },
        fullWidth && styles.fullWidth,
        (kind === 'ghost' || kind === 'ghostDestructive') && styles.ghost,
        style,
      ]}>
      <View style={[styles.content, loading && styles.hidden]}>
        {icon ? <Icon name={icon} size={size === 'sm' ? 16 : 18} color={palette.fg} /> : null}
        <Text style={[size === 'sm' ? Type.label : Type.bodyStrong, { color: palette.fg, fontFamily: FontFamily }]} numberOfLines={1}>
          {title}
        </Text>
      </View>
      {loading ? (
        <View style={styles.spinner}>
          <ActivityIndicator color={palette.fg} />
        </View>
      ) : null}
    </Tappable>
  );
}

const styles = StyleSheet.create({
  base: { borderWidth: 1, alignItems: 'center', justifyContent: 'center', alignSelf: 'flex-start' },
  fullWidth: { alignSelf: 'stretch' },
  ghost: { paddingHorizontal: Spacing.x2 },
  content: { flexDirection: 'row', alignItems: 'center', gap: Spacing.x2 },
  hidden: { opacity: 0 },
  spinner: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
});
