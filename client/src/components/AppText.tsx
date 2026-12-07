import { StyleSheet, Text, type TextProps } from 'react-native';

import { FontFamily, Type, type ThemeColor, type TypeStyle } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/** Type scale from the design system plus a few legacy aliases kept for older call sites. */
export type TextVariant = TypeStyle | 'subheading' | 'secondary' | 'small' | 'mono';

export interface AppTextProps extends TextProps {
  variant?: TextVariant;
  color?: ThemeColor;
  /** Tabular figures for money and counts. */
  tabular?: boolean;
  align?: 'left' | 'center' | 'right';
}

const ALIAS: Record<Exclude<TextVariant, TypeStyle>, { type: TypeStyle; color: ThemeColor }> = {
  subheading: { type: 'heading', color: 'text' },
  secondary: { type: 'body', color: 'textSecondary' },
  small: { type: 'caption', color: 'textSecondary' },
  mono: { type: 'caption', color: 'textSecondary' },
};

export function AppText({ variant = 'body', color, tabular, align, style, ...rest }: AppTextProps) {
  const theme = useTheme();
  const alias = (ALIAS as Record<string, { type: TypeStyle; color: ThemeColor } | undefined>)[variant];
  const type: TypeStyle = alias ? alias.type : (variant as TypeStyle);
  const defaultColor: ThemeColor = alias ? alias.color : type === 'caption' || type === 'label' ? 'textSecondary' : 'text';
  return (
    <Text
      style={[
        Type[type],
        { color: theme[color ?? defaultColor], fontFamily: FontFamily },
        tabular && styles.tabular,
        align && { textAlign: align },
        variant === 'mono' && styles.mono,
        style,
      ]}
      {...rest}
    />
  );
}

const styles = StyleSheet.create({
  tabular: { fontVariant: ['tabular-nums'] },
  mono: { fontFamily: 'monospace' },
});
