import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Spacing } from '@/constants/theme';

export function SectionHeader({ title, caption, action }: { title: string; caption?: string; action?: { label: string; onPress: () => void } }) {
  return (
    <View style={styles.row}>
      <View style={styles.text}>
        <AppText variant="heading">{title}</AppText>
        {caption ? <AppText variant="caption">{caption}</AppText> : null}
      </View>
      {action ? <Button title={action.label} variant="ghost" size="sm" onPress={action.onPress} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.x3, paddingTop: Spacing.x2 },
  text: { flex: 1, gap: 2 },
});
