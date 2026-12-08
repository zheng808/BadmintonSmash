import { COMMON_TIMEZONES, deviceTimezone, effectiveTimeZone, safeTimeZone } from '@badmintonsmash/shared';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { BottomSheet, SheetOption } from '@/components/BottomSheet';
import { Icon } from '@/components/Icon';
import { Tappable } from '@/components/Tappable';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useLocale, useT } from '@/i18n';

const ZH_CITY: Record<string, string> = {
  'America/Vancouver': '温哥华',
  'America/Edmonton': '埃德蒙顿',
  'America/Winnipeg': '温尼伯',
  'America/Toronto': '多伦多',
  'America/Halifax': '哈利法克斯',
  'America/St_Johns': '圣约翰斯',
  'America/Los_Angeles': '洛杉矶',
  'America/Denver': '丹佛',
  'America/Chicago': '芝加哥',
  'America/New_York': '纽约',
  'Asia/Shanghai': '上海',
  'Asia/Hong_Kong': '香港',
  'Asia/Taipei': '台北',
  'Asia/Singapore': '新加坡',
  'Asia/Tokyo': '东京',
  'Australia/Sydney': '悉尼',
  'Europe/London': '伦敦',
  UTC: 'UTC',
};

function offsetLabel(zone: string): string {
  try {
    return new Intl.DateTimeFormat('en-US', { timeZone: effectiveTimeZone(zone, new Date()), timeZoneName: 'shortOffset' }).formatToParts(new Date()).find((p) => p.type === 'timeZoneName')?.value ?? '';
  } catch {
    return '';
  }
}

function cityName(zone: string, zh: boolean): string {
  if (zh && ZH_CITY[zone]) return ZH_CITY[zone];
  return (zone.split('/').pop() ?? zone).replace(/_/g, ' ');
}

/** "America/Vancouver · GMT-8 温哥华". */
export function timeZoneLabel(zone: string, zh: boolean): string {
  return `${zone} · ${offsetLabel(zone)} ${cityName(zone, zh)}`.trim();
}

interface TimeZonePickerProps {
  label: string;
  value: string;
  onChange: (zone: string) => void;
  error?: string;
}

/** Picks an IANA zone from the device zone plus common zones; free text is never accepted. */
export function TimeZonePicker({ label, value, onChange, error }: TimeZonePickerProps) {
  const t = useT();
  const theme = useTheme();
  const zh = useLocale() === 'zh-CN';
  const [open, setOpen] = useState(false);
  const device = deviceTimezone();
  const zones = [device, ...COMMON_TIMEZONES.filter((z) => z !== device)];
  const valid = safeTimeZone(value) === value;

  return (
    <View style={styles.wrap}>
      <AppText variant="label" color="text">
        {label}
      </AppText>
      <Tappable
        accessibilityLabel={`${label}: ${value}`}
        onPress={() => setOpen(true)}
        pressScale={false}
        style={[styles.field, { backgroundColor: theme.surfaceAlt, borderColor: error || !valid ? theme.danger : theme.border }]}>
        <AppText style={styles.flex} numberOfLines={1}>
          {valid ? timeZoneLabel(value, zh) : value}
        </AppText>
        <Icon name="chevron-down" size={18} color={theme.textSecondary} />
      </Tappable>
      {error ? (
        <AppText variant="caption" color="danger">
          {error}
        </AppText>
      ) : (
        <AppText variant="caption">{t.form.bcZoneNote}</AppText>
      )}
      <BottomSheet visible={open} onClose={() => setOpen(false)} title={t.form.pickTimezone}>
        <ScrollView style={styles.list} keyboardShouldPersistTaps="handled">
          {zones.map((zone, i) => (
            <SheetOption
              key={zone}
              icon={i === 0 ? 'phone-portrait-outline' : 'globe-outline'}
              label={timeZoneLabel(zone, zh)}
              caption={i === 0 ? t.form.deviceZone : undefined}
              selected={zone === value}
              onPress={() => {
                onChange(zone);
                setOpen(false);
              }}
            />
          ))}
        </ScrollView>
      </BottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Spacing.x1 + 2 },
  field: { minHeight: 48, borderWidth: 1, borderRadius: Radius.sm, paddingHorizontal: Spacing.x3, flexDirection: 'row', alignItems: 'center', gap: Spacing.x2 },
  flex: { flex: 1 },
  list: { maxHeight: 420 },
});
