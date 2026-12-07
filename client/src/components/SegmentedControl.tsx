import { StyleSheet, Text, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Tappable } from '@/components/Tappable';
import { Elevation, FontFamily, Radius, Spacing, Type } from '@/constants/theme';
import { useScheme, useTheme } from '@/hooks/use-theme';

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
}

export function SegmentedControl<T extends string>({ label, options, value, onChange }: { label?: string; options: readonly SegmentOption<T>[]; value: T; onChange: (v: T) => void }) {
  const theme = useTheme();
  const scheme = useScheme();
  return (
    <View style={styles.wrap}>
      {label ? (
        <AppText variant="label" color="text">
          {label}
        </AppText>
      ) : null}
      <View style={[styles.track, { backgroundColor: theme.surfaceAlt }]} accessibilityRole="radiogroup">
        {options.map((o) => {
          const selected = o.value === value;
          return (
            <Tappable
              key={o.value}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              accessibilityLabel={o.label}
              pressScale={false}
              onPress={() => onChange(o.value)}
              style={[styles.segment, selected && { backgroundColor: theme.surface, ...Elevation.card(scheme) }]}>
              <Text style={[Type.label, { color: selected ? theme.text : theme.textSecondary, fontFamily: FontFamily }]} numberOfLines={1}>
                {o.label}
              </Text>
            </Tappable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Spacing.x1 + 2 },
  track: { flexDirection: 'row', borderRadius: Radius.md, padding: 4, gap: 4 },
  segment: { flex: 1, minHeight: 40, alignItems: 'center', justifyContent: 'center', borderRadius: Radius.sm, paddingHorizontal: Spacing.x2 },
});
