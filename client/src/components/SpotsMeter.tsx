import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useT } from '@/i18n';

interface SpotsMeterProps {
  confirmed: number;
  capacity: number;
  waitlist: number;
  size?: 'sm' | 'md';
  /** Hide the "8/12 · 候补 2" caption. */
  bare?: boolean;
  /** Replace the default caption (e.g. "还剩 3 位"). */
  caption?: string;
}

/** Thin progress bar plus "confirmed/capacity · waitlist" caption in tabular figures. */
export function SpotsMeter({ confirmed, capacity, waitlist, size = 'sm', bare, caption }: SpotsMeterProps) {
  const theme = useTheme();
  const t = useT();
  const pct = Math.min(1, confirmed / Math.max(1, capacity));
  const full = confirmed >= capacity;
  const label = `${confirmed}/${capacity}${waitlist > 0 ? ` · ${t.event.waitlist} ${waitlist}` : ''}`;
  return (
    <View style={styles.wrap} accessibilityLabel={label} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: capacity, now: confirmed }}>
      <View style={[styles.track, { height: size === 'md' ? 8 : 6, backgroundColor: theme.surfaceAlt }]}>
        <View style={[styles.fill, { width: `${pct * 100}%`, backgroundColor: full ? theme.warning : theme.primary }]} />
      </View>
      {!bare ? (
        <AppText variant={size === 'md' ? 'label' : 'caption'} tabular color={size === 'md' ? 'text' : 'textSecondary'}>
          {caption ?? label}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Spacing.x1 + 2, flex: 1 },
  track: { borderRadius: Radius.pill, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: Radius.pill },
});
