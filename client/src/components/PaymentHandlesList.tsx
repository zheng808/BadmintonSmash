import type { PaymentHandles } from '@badmintonsmash/shared';
import { Platform, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { useToast } from '@/components/Dialog';
import { IconButton } from '@/components/IconButton';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useT } from '@/i18n';
import { copyText } from '@/lib/share';

const KEYS = ['etransfer', 'wechat', 'alipay', 'venmo', 'zelle', 'paypal', 'other'] as const;

/** Host's payment handles as label/value rows with a copy button (share sheet on native). */
export function PaymentHandlesList({ handles, title }: { handles: PaymentHandles | undefined; title?: string }) {
  const t = useT();
  const theme = useTheme();
  const toast = useToast();
  const rows = KEYS.filter((k) => handles?.[k]);
  if (rows.length === 0) return null;
  const copy = async (value: string) => {
    const outcome = await copyText(value);
    if (outcome === 'copied') toast(t.common.copied);
  };
  return (
    <View style={styles.wrap}>
      {title ? (
        <AppText variant="label" color="text">
          {title}
        </AppText>
      ) : null}
      {rows.map((k, i) => {
        const value = handles?.[k] ?? '';
        return (
          <View key={k} style={[styles.row, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border }]}>
            <View style={styles.text}>
              <AppText variant="caption">{t.profile[k]}</AppText>
              <AppText selectable>{value}</AppText>
            </View>
            <IconButton name={Platform.OS === 'web' ? 'copy-outline' : 'share-outline'} accessibilityLabel={`${t.common.copy} ${t.profile[k]}`} onPress={() => void copy(value)} tonal size={18} />
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.x3, paddingVertical: Spacing.x2, minHeight: 56 },
  text: { flex: 1, gap: 2 },
});
