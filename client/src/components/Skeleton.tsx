import { useEffect, useRef } from 'react';
import { Animated, Platform, StyleSheet, View, type DimensionValue, type StyleProp, type ViewStyle } from 'react-native';

import { Motion, Radius, Spacing } from '@/constants/theme';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { useTheme } from '@/hooks/use-theme';

interface SkeletonProps {
  width?: DimensionValue;
  height?: number;
  radius?: number;
  style?: StyleProp<ViewStyle>;
}

/** surfaceAlt block with a 1.2 s opacity shimmer (static under reduce-motion). */
export function Skeleton({ width = '100%', height = 16, radius = Radius.sm, style }: SkeletonProps) {
  const theme = useTheme();
  const reduced = useReducedMotion();
  const opacity = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (reduced) return undefined;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 0.45, duration: Motion.shimmer / 2, useNativeDriver: Platform.OS !== 'web' }),
        Animated.timing(opacity, { toValue: 1, duration: Motion.shimmer / 2, useNativeDriver: Platform.OS !== 'web' }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [opacity, reduced]);
  return <Animated.View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[{ width, height, borderRadius: radius, backgroundColor: theme.surfaceAlt, opacity }, style]} />;
}

export function EventCardSkeleton() {
  const theme = useTheme();
  return (
    <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
      <Skeleton width={56} height={64} radius={Radius.md} />
      <View style={styles.lines}>
        <Skeleton width="70%" height={20} />
        <Skeleton width="55%" height={14} />
        <Skeleton width="45%" height={14} />
        <Skeleton height={6} radius={Radius.pill} style={{ marginTop: Spacing.x1 }} />
      </View>
    </View>
  );
}

export function ListSkeleton({ count = 3 }: { count?: number }) {
  return (
    <View style={styles.list}>
      {Array.from({ length: count }, (_, i) => (
        <EventCardSkeleton key={i} />
      ))}
    </View>
  );
}

export function HeroSkeleton() {
  return (
    <View style={styles.hero}>
      <Skeleton width="80%" height={32} />
      <Skeleton width="40%" height={28} radius={Radius.pill} />
      <Skeleton width="65%" height={18} />
      <Skeleton width="55%" height={18} />
      <Skeleton width="50%" height={18} />
      <Skeleton height={8} radius={Radius.pill} style={{ marginTop: Spacing.x2 }} />
      <Skeleton height={96} radius={Radius.md} style={{ marginTop: Spacing.x4 }} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', gap: Spacing.x3, padding: Spacing.x4, borderWidth: 1, borderRadius: Radius.md },
  lines: { flex: 1, gap: Spacing.x2 },
  list: { gap: Spacing.x3 },
  hero: { gap: Spacing.x3, paddingTop: Spacing.x2 },
});
