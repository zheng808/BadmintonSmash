import { effectiveTimeZone, formatCents, spotsLeft, type EventSummary } from '@badmintonsmash/shared';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { useSession } from '@/auth/session';
import { AppText } from '@/components/AppText';
import { Card } from '@/components/Card';
import { Icon } from '@/components/Icon';
import { LevelChip } from '@/components/LevelChip';
import { Pill, type PillVariant } from '@/components/Pill';
import { SpotsMeter } from '@/components/SpotsMeter';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { dateLocale, useLocale, useT } from '@/i18n';

export function statusTone(status: EventSummary['status']): PillVariant {
  switch (status) {
    case 'open':
      return 'confirmed';
    case 'closed':
      return 'warning';
    case 'cancelled':
      return 'cancelled';
    case 'completed':
      return 'info';
    case 'draft':
      return 'neutral';
  }
}

function dateParts(iso: string, zone: string, locale: string) {
  const d = new Date(iso);
  const timeZone = effectiveTimeZone(zone, d);
  const part = (opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale, { ...opts, timeZone }).format(d);
  return { weekday: part({ weekday: 'short' }), day: part({ day: 'numeric' }), month: part({ month: 'short' }) };
}

function timeRange(startsAt: string, endsAt: string, zone: string, locale: string) {
  const timeZone = effectiveTimeZone(zone, startsAt);
  const fmt = new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit', timeZone });
  return `${fmt.format(new Date(startsAt))} – ${fmt.format(new Date(endsAt))}`;
}

/** Date block left; title + level, venue and time rows, spots meter and my-status pill right. */
export function EventCard({ item }: { item: EventSummary }) {
  const t = useT();
  const locale = dateLocale(useLocale());
  const theme = useTheme();
  const { session } = useSession();
  const viewerIsHost = session.status === 'signedIn' && session.userId === item.hostId;
  const { weekday, day, month } = dateParts(item.startsAt, item.timezone, locale);
  const cancelled = item.status === 'cancelled';
  const left = spotsLeft(item);
  const spotsCaption = left > 0 ? t.share.spotsLeft(left) : t.share.full(item.waitlistCount);
  const feeText = (() => {
    const c = item.fee.currency;
    if (item.settledPerPlayerCents !== undefined) return t.event.feeFinalized(formatCents(item.settledPerPlayerCents, c));
    if (item.fee.mode === 'fixed' && item.fee.fixedAmountCents !== undefined) return t.event.feeFixed(formatCents(item.fee.fixedAmountCents, c));
    if (item.fee.estimateCents !== undefined) return t.event.feeEstimate(formatCents(item.fee.estimateCents, c));
    return t.event.feeSettleAfter;
  })();
  const myPill = (() => {
    if (item.myAmountOwedCents !== undefined && item.myAmountOwedCents > 0 && item.myPaymentStatus !== 'paid' && item.myPaymentStatus !== 'waived') {
      return <Pill label={t.event.youOwe(formatCents(item.myAmountOwedCents, item.fee.currency))} variant="unpaid" />;
    }
    if (item.mySignupStatus === 'confirmed') return <Pill label={t.event.youAreIn} variant="confirmed" />;
    if (item.mySignupStatus === 'waitlisted') return <Pill label={t.event.waitlist} variant="waitlist" />;
    if (item.status !== 'open') return <Pill label={t.event.status[item.status]} variant={statusTone(item.status)} />;
    if (item.confirmedCount >= item.capacity) return <Pill label={t.event.full} variant="full" />;
    return null;
  })();

  return (
    <Card onPress={() => router.push({ pathname: '/e/[id]', params: { id: item.eventId } })} accessibilityLabel={`${item.title}, ${weekday} ${day} ${month}`} style={styles.card}>
      <View style={[styles.date, { backgroundColor: cancelled ? theme.surfaceAlt : theme.primarySoft }]}>
        <AppText variant="caption" color={cancelled ? 'textSecondary' : 'primary'}>
          {weekday}
        </AppText>
        <AppText variant="title" tabular color={cancelled ? 'textSecondary' : 'primary'} style={styles.day}>
          {day}
        </AppText>
        <AppText variant="caption" color={cancelled ? 'textSecondary' : 'primary'}>
          {month}
        </AppText>
      </View>
      <View style={styles.body}>
        <View style={styles.titleRow}>
          <AppText variant="heading" style={styles.title} numberOfLines={2}>
            {item.title}
          </AppText>
          <LevelChip level={item.level} small />
          {viewerIsHost ? <Pill label={item.visibility === 'public' ? t.event.visibilityPublicPill : t.event.visibilityLinkPill} variant={item.visibility === 'public' ? 'confirmed' : 'neutral'} small /> : null}
        </View>
        <View style={styles.meta}>
          <Icon name="location-outline" size={16} />
          <AppText variant="caption" numberOfLines={1} style={styles.metaText}>
            {item.venue.name}
          </AppText>
        </View>
        <View style={styles.meta}>
          <Icon name="time-outline" size={16} />
          <AppText variant="caption" tabular numberOfLines={1} style={styles.metaText}>
            {timeRange(item.startsAt, item.endsAt, item.timezone, locale)}
          </AppText>
        </View>
        <View style={styles.meta}>
          <Icon name="cash-outline" size={16} />
          <AppText variant="caption" tabular numberOfLines={1} style={styles.metaText}>
            {feeText}
          </AppText>
        </View>
        {item.hostDisplayName ? (
          <View style={styles.meta}>
            <Icon name="person-outline" size={16} />
            <AppText variant="caption" numberOfLines={1} style={styles.metaText}>
              {item.hostDisplayName}
            </AppText>
          </View>
        ) : null}
        <View style={styles.bottom}>
          <SpotsMeter confirmed={item.confirmedCount} capacity={item.capacity} waitlist={item.waitlistCount} caption={spotsCaption} />
          {myPill}
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', gap: Spacing.x3, padding: Spacing.x3 },
  date: { width: 56, paddingVertical: Spacing.x2, borderRadius: Radius.md, alignItems: 'center', justifyContent: 'center', alignSelf: 'flex-start' },
  day: { lineHeight: 28 },
  body: { flex: 1, gap: Spacing.x1 + 2 },
  titleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.x2 },
  title: { flex: 1 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: Spacing.x1 + 2 },
  metaText: { flex: 1 },
  bottom: { flexDirection: 'row', alignItems: 'flex-end', gap: Spacing.x3, paddingTop: Spacing.x1 },
});
