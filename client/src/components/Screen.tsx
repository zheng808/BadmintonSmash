import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, RefreshControl, ScrollView, StyleSheet, View, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ErrorBoundary } from '@/components/ErrorBoundary';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useResponsive } from '@/hooks/use-responsive';
import { useTheme } from '@/hooks/use-theme';

interface ScreenProps {
  children: ReactNode;
  /** Wrap in a ScrollView (default true). Use false for FlatList screens. */
  scroll?: boolean;
  padded?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  style?: ViewStyle;
  /** Extra bottom padding, e.g. StickyBarHeight when a sticky action bar overlays the content. */
  bottomInset?: number;
}

/** Screen background with a centred content column (max 640 px), gutters 16/24 and safe-area bottom padding. */
export function Screen({ children, scroll = true, padded = true, refreshing, onRefresh, style, bottomInset = 0 }: ScreenProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { gutter } = useResponsive();
  const paddingBottom = insets.bottom + Spacing.x6 + bottomInset;

  if (!scroll) {
    return (
      <View style={[styles.root, { backgroundColor: theme.bg }]}>
        <View style={[styles.column, styles.fill, padded && { paddingHorizontal: gutter }, style]}>
          <ErrorBoundary>{children}</ErrorBoundary>
        </View>
      </View>
    );
  }
  return (
    <KeyboardAvoidingView style={[styles.root, { backgroundColor: theme.bg }]} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={theme.primary} /> : undefined}>
        <View style={[styles.column, padded && { padding: gutter, gap: Spacing.x4 }, { paddingBottom }, style]}>
          <ErrorBoundary>{children}</ErrorBoundary>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  fill: { flex: 1 },
  scrollContent: { flexGrow: 1, alignItems: 'center' },
  column: { width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center' },
});
