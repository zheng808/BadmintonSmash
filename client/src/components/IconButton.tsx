import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

import { Icon, type IconName } from '@/components/Icon';
import { Tappable } from '@/components/Tappable';
import { HitSize, Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

interface IconButtonProps {
  name: IconName;
  /** Required: icon-only controls must be labelled. */
  accessibilityLabel: string;
  onPress?: () => void;
  color?: string;
  size?: number;
  tonal?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}

/** 44 pt icon-only button. */
export function IconButton({ name, accessibilityLabel, onPress, color, size = 22, tonal, disabled, style }: IconButtonProps) {
  const theme = useTheme();
  return (
    <Tappable accessibilityLabel={accessibilityLabel} onPress={onPress} disabled={disabled} style={[styles.base, tonal && { backgroundColor: theme.surfaceAlt }, style]}>
      <Icon name={name} size={size} color={color ?? theme.text} />
    </Tappable>
  );
}

const styles = StyleSheet.create({
  base: { width: HitSize, height: HitSize, borderRadius: Radius.pill, alignItems: 'center', justifyContent: 'center' },
});
