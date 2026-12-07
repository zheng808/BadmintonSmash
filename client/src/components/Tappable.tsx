import { useRef, useState, type ReactNode } from 'react';
import { Animated, Platform, Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';

import { Motion } from '@/constants/theme';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { useTheme } from '@/hooks/use-theme';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export interface TappableProps extends Omit<PressableProps, 'style' | 'children'> {
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Press feedback: scale 0.98 + opacity 0.9 (fade only under reduce-motion). */
  pressScale?: boolean;
}

/**
 * Pressable with the design-system feedback baked in: press scale/opacity, hover opacity and a
 * 2 px primary focus ring on web, pointer cursor, and accessibilityRole=button by default.
 */
export function Tappable({ children, style, pressScale = true, disabled, onPressIn, onPressOut, onHoverIn, onHoverOut, onFocus, onBlur, accessibilityRole = 'button', ...rest }: TappableProps) {
  const theme = useTheme();
  const reduced = useReducedMotion();
  const scale = useRef(new Animated.Value(1)).current;
  const opacity = useRef(new Animated.Value(1)).current;
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);

  const animate = (down: boolean) => {
    const duration = Motion.fast;
    Animated.parallel([
      Animated.timing(opacity, { toValue: down ? Motion.pressOpacity : 1, duration, useNativeDriver: Platform.OS !== 'web' }),
      ...(pressScale && !reduced ? [Animated.timing(scale, { toValue: down ? Motion.pressScale : 1, duration, useNativeDriver: Platform.OS !== 'web' })] : []),
    ]).start();
  };

  const web = Platform.OS === 'web';
  return (
    <AnimatedPressable
      accessibilityRole={accessibilityRole}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPressIn={(e) => {
        animate(true);
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        animate(false);
        onPressOut?.(e);
      }}
      onHoverIn={(e) => {
        setHovered(true);
        onHoverIn?.(e);
      }}
      onHoverOut={(e) => {
        setHovered(false);
        onHoverOut?.(e);
      }}
      onFocus={(e) => {
        setFocused(true);
        onFocus?.(e);
      }}
      onBlur={(e) => {
        setFocused(false);
        onBlur?.(e);
      }}
      style={[
        web && { cursor: disabled ? 'auto' : 'pointer' },
        { transform: [{ scale }], opacity: disabled ? 0.5 : opacity },
        web && hovered && !disabled && { opacity: Motion.pressOpacity },
        web && focused && { outlineStyle: 'solid', outlineWidth: 2, outlineColor: theme.primary, outlineOffset: 2 },
        style,
      ]}
      {...rest}>
      {children}
    </AnimatedPressable>
  );
}
