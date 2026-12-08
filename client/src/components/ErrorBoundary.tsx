import { Component, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useT } from '@/i18n';

interface BoundaryProps {
  children: ReactNode;
  fallback: (error: Error, reset: () => void) => ReactNode;
}
interface BoundaryState {
  error?: Error;
}

class Boundary extends Component<BoundaryProps, BoundaryState> {
  override state: BoundaryState = {};

  static getDerivedStateFromError(error: Error): BoundaryState {
    return { error };
  }

  override componentDidCatch(error: Error): void {
    console.warn('[ErrorBoundary]', error);
  }

  reset = () => this.setState({ error: undefined });

  override render() {
    return this.state.error ? this.props.fallback(this.state.error, this.reset) : this.props.children;
  }
}

function Fallback({ error, reset }: { error: Error; reset: () => void }) {
  const t = useT();
  const theme = useTheme();
  return (
    <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]} accessibilityRole="alert">
      <Icon name="alert-circle-outline" size={28} color={theme.danger} />
      <AppText variant="heading">{t.common.pageError}</AppText>
      <AppText variant="caption" numberOfLines={3}>
        {error.message}
      </AppText>
      <Button title={t.common.retry} variant="tonal" onPress={reset} />
    </View>
  );
}

/** Catches render errors below it and shows a friendly card with a retry; state above the boundary survives. */
export function ErrorBoundary({ children }: { children: ReactNode }) {
  return <Boundary fallback={(error, reset) => <Fallback error={error} reset={reset} />}>{children}</Boundary>;
}

const styles = StyleSheet.create({
  card: { margin: Spacing.x4, padding: Spacing.x6, borderRadius: Radius.lg, borderWidth: 1, alignItems: 'center', gap: Spacing.x3 },
});
