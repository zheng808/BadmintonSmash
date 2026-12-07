import type { StyleProp, ViewStyle } from 'react-native';

import { Pill, type PillVariant } from '@/components/Pill';

/** Legacy alias: older call sites used tone names; maps onto Pill variants. */
export type ChipTone = 'neutral' | 'success' | 'warning' | 'danger' | 'info' | 'primary';

export function Chip({ label, tone = 'neutral', style }: { label: string; tone?: ChipTone; style?: StyleProp<ViewStyle> }) {
  return <Pill label={label} variant={tone as PillVariant} style={style} />;
}
