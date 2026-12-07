import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/AppText';
import { Icon, type IconName } from '@/components/Icon';
import { Tappable } from '@/components/Tappable';
import { Elevation, MaxContentWidth, Motion, Radius, Spacing } from '@/constants/theme';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { useTheme } from '@/hooks/use-theme';
import { useT } from '@/i18n';

interface BottomSheetProps {
  visible: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
}

/** Modal sheet from the bottom: grab handle, radius lg, overlay backdrop, 250 ms slide (fade under reduce-motion). */
export function BottomSheet({ visible, onClose, title, children }: BottomSheetProps) {
  const theme = useTheme();
  const t = useT();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const [mounted, setMounted] = useState(visible);
  const progress = useRef(new Animated.Value(0)).current; // 0 closed, 1 open
  const native = Platform.OS !== 'web';

  useEffect(() => {
    if (visible) {
      setMounted(true);
      Animated.timing(progress, { toValue: 1, duration: Motion.normal, useNativeDriver: native }).start();
    } else if (mounted) {
      Animated.timing(progress, { toValue: 0, duration: Motion.normal, useNativeDriver: native }).start(({ finished }) => {
        if (finished) setMounted(false);
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  if (!mounted) return null;
  const translateY = reduced ? 0 : progress.interpolate({ inputRange: [0, 1], outputRange: [320, 0] });
  return (
    <Modal transparent visible={mounted} animationType="none" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.root}>
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: theme.overlay, opacity: progress }]}>
          <Pressable style={styles.fill} onPress={onClose} accessibilityRole="button" accessibilityLabel={t.common.close} />
        </Animated.View>
        <Animated.View
          accessibilityViewIsModal
          style={[styles.sheet, { backgroundColor: theme.surface, paddingBottom: insets.bottom + Spacing.x4, opacity: progress, transform: [{ translateY }] }, Elevation.sheet]}>
          <View style={[styles.handle, { backgroundColor: theme.border }]} />
          {title ? (
            <AppText variant="heading" style={styles.title}>
              {title}
            </AppText>
          ) : null}
          {children}
        </Animated.View>
      </View>
    </Modal>
  );
}

interface SheetOptionProps {
  icon?: IconName;
  label: string;
  caption?: string;
  onPress: () => void;
  destructive?: boolean;
  disabled?: boolean;
  selected?: boolean;
}

/** 56 pt option row inside a BottomSheet. */
export function SheetOption({ icon, label, caption, onPress, destructive, disabled, selected }: SheetOptionProps) {
  const theme = useTheme();
  const color = destructive ? theme.danger : theme.text;
  return (
    <Tappable onPress={onPress} disabled={disabled} accessibilityLabel={label} accessibilityState={{ disabled: !!disabled, selected: !!selected }} pressScale={false} style={[styles.option, selected && { backgroundColor: theme.surfaceAlt }]}>
      {icon ? <Icon name={icon} size={22} color={color} /> : null}
      <View style={styles.optionText}>
        <AppText variant="bodyStrong" color={destructive ? 'danger' : 'text'}>
          {label}
        </AppText>
        {caption ? <AppText variant="caption">{caption}</AppText> : null}
      </View>
      {selected ? <Icon name="checkmark" size={20} color={theme.primary} /> : null}
    </Tappable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  fill: { flex: 1 },
  sheet: { width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center', borderTopLeftRadius: Radius.lg, borderTopRightRadius: Radius.lg, paddingHorizontal: Spacing.x4, paddingTop: Spacing.x2, gap: Spacing.x1 },
  handle: { width: 36, height: 4, borderRadius: Radius.pill, alignSelf: 'center', marginBottom: Spacing.x2 },
  title: { paddingVertical: Spacing.x2 },
  option: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: Spacing.x3, paddingHorizontal: Spacing.x2, borderRadius: Radius.sm },
  optionText: { flex: 1, gap: 2 },
});
