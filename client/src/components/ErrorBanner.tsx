import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useT } from '@/i18n';

export function ErrorBanner({ message, detail, onRetry, tone = 'danger' }: { message: string; /** Original server text, shown only when 详情 is expanded. */ detail?: string; onRetry?: () => void; tone?: 'danger' | 'warning' | 'info' }) {
  const [open, setOpen] = useState(false);
  const theme = useTheme();
  const t = useT();
  const bg = tone === 'danger' ? theme.dangerSoft : tone === 'warning' ? theme.warningSoft : theme.accentSoft;
  const fgKey = tone === 'danger' ? 'danger' : tone === 'warning' ? 'warning' : 'accent';
  const icon = tone === 'danger' ? 'alert-circle-outline' : tone === 'warning' ? 'alert-circle-outline' : 'information-circle-outline';
  return (
    <View style={[styles.wrap, { backgroundColor: bg }]} accessibilityRole="alert">
      <Icon name={icon} size={20} color={theme[fgKey]} />
      <AppText color={fgKey} style={styles.text}>
        {message}
      </AppText>
      {detail ? <Button title={t.common.details} onPress={() => setOpen((v) => !v)} variant="ghost" size="sm" /> : null}
      {onRetry ? <Button title={t.common.retry} onPress={onRetry} variant="ghost" size="sm" /> : null}
      {detail && open ? (
        <AppText variant="caption" selectable style={styles.detail}>
          {detail}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { borderRadius: Radius.md, padding: Spacing.x3, gap: Spacing.x2, flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' },
  text: { flex: 1, minWidth: 160 },
  detail: { width: '100%' },
});
