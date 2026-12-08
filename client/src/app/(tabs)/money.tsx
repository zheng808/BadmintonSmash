import { formatCents, formatDateTime, type OwedItem, type OwedToMeItem, type Signup } from '@badmintonsmash/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { api } from '@/api/client';
import { useMoney } from '@/api/hooks';
import { useSession } from '@/auth/session';
import { keys } from '@/api/keys';
import { AppText } from '@/components/AppText';
import { Avatar } from '@/components/Avatar';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { EmptyState } from '@/components/EmptyState';
import { ErrorBanner } from '@/components/ErrorBanner';
import { LanguageToggle } from '@/components/LanguageToggle';
import { LargeTitle } from '@/components/LargeTitle';
import { PaymentHandlesList } from '@/components/PaymentHandlesList';
import { Pill } from '@/components/Pill';
import { Screen } from '@/components/Screen';
import { SectionHeader } from '@/components/SectionHeader';
import { ListSkeleton } from '@/components/Skeleton';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { dateLocale, useLocale, useT } from '@/i18n';
import { errorDetail, errorMessage } from '@/lib/errors';

function OwedCard({ item }: { item: OwedItem }) {
  const t = useT();
  const locale = useLocale();
  const qc = useQueryClient();
  const claim = useMutation({
    mutationFn: () => api.patch<{ signup: Signup }>(`/events/${item.eventId}/signups/me`, { claimedPaid: true }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: keys.money });
      void qc.invalidateQueries({ queryKey: keys.event(item.eventId) });
    },
  });
  const mismatch =
    item.settledPerPlayerCents !== undefined && item.paymentStatus === 'paid' && item.amountOwedCents !== item.settledPerPlayerCents
      ? t.event.paidMismatch(formatCents(item.amountOwedCents, item.currency), formatCents(item.settledPerPlayerCents, item.currency))
      : undefined;
  const pill =
    item.paymentStatus === 'paid' ? (
      <Pill label={t.event.paid} variant="paid" />
    ) : item.paymentStatus === 'waived' ? (
      <Pill label={t.event.waived} variant="waived" />
    ) : item.claimedPaidAt ? (
      <Pill label={t.event.claimedPaid} variant="info" />
    ) : (
      <Pill label={t.event.unpaid} variant="unpaid" />
    );
  return (
    <Card>
      <View style={styles.hostRow}>
        <Avatar userId={item.hostId} name={item.hostDisplayName} size={44} />
        <View style={styles.flex}>
          <AppText variant="bodyStrong" numberOfLines={1}>
            {item.hostDisplayName}
          </AppText>
          <AppText variant="caption" numberOfLines={1}>
            {item.title} · {formatDateTime(item.startsAt, item.timezone, dateLocale(locale))}
          </AppText>
        </View>
        <AppText variant="title" tabular>
          {formatCents(item.amountOwedCents, item.currency)}
        </AppText>
      </View>
      {pill}
      {mismatch ? (
        <AppText variant="caption" color="warning">
          {mismatch}
        </AppText>
      ) : null}
      {item.paymentStatus === 'unpaid' ? (
        <>
          <PaymentHandlesList handles={item.paymentHandles} />
          {!item.claimedPaidAt ? <Button title={t.event.iPaid} size="md" fullWidth loading={claim.isPending} onPress={() => claim.mutate()} icon="checkmark-circle-outline" /> : null}
          {claim.isError ? <ErrorBanner message={errorMessage(claim.error)} detail={errorDetail(claim.error)} /> : null}
        </>
      ) : null}
      <Button title={t.share.openEvent} variant="ghost" size="sm" onPress={() => router.push({ pathname: '/e/[id]', params: { id: item.eventId } })} />
    </Card>
  );
}

function OwedToMeCard({ item }: { item: OwedToMeItem }) {
  const t = useT();
  const theme = useTheme();
  const locale = useLocale();
  const total = item.collectedCents + item.outstandingCents + item.waivedCents;
  const pct = total > 0 ? (item.collectedCents + item.waivedCents) / total : 0;
  return (
    <Card onPress={() => router.push({ pathname: '/e/[id]/roster', params: { id: item.eventId } })} accessibilityLabel={item.title}>
      <AppText variant="heading" numberOfLines={2}>
        {item.title}
      </AppText>
      <AppText variant="caption">{formatDateTime(item.startsAt, item.timezone, dateLocale(locale))}</AppText>
      <View style={[styles.track, { backgroundColor: theme.surfaceAlt }]}>
        <View style={[styles.fill, { width: `${Math.round(pct * 100)}%`, backgroundColor: theme.primary }]} />
      </View>
      <View style={styles.stats}>
        <Stat label={t.money.collected} value={formatCents(item.collectedCents, item.currency)} />
        <Stat label={t.money.outstanding} value={formatCents(item.outstandingCents, item.currency)} />
        {item.waivedCents > 0 ? <Stat label={t.settle.waived} value={formatCents(item.waivedCents, item.currency)} /> : null}
      </View>
      <AppText variant="caption" tabular>
        {t.money.counts(item.paidCount, item.claimedCount, item.unpaidCount)}
      </AppText>
    </Card>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.stat}>
      <AppText variant="caption">{label}</AppText>
      <AppText variant="bodyStrong" tabular>
        {value}
      </AppText>
    </View>
  );
}

export default function MoneyScreen() {
  const t = useT();
  const q = useMoney();
  const { session } = useSession();
  const signedIn = session.status === 'signedIn';
  return (
    <Screen refreshing={q.isRefetching} onRefresh={() => void q.refetch()} padded={false}>
      <View style={styles.pad}>
        <LargeTitle title={t.money.title} right={<LanguageToggle />} />
        {!signedIn ? <EmptyState title={t.money.signedOut} icon="wallet-outline" /> : null}
        {signedIn && q.isLoading ? <ListSkeleton /> : null}
        {q.isError ? <ErrorBanner message={errorMessage(q.error)} detail={errorDetail(q.error)} onRetry={() => void q.refetch()} /> : null}
        {q.data ? (
          <>
            <SectionHeader title={t.money.youOwe} />
            {q.data.owed.length === 0 ? <EmptyState title={t.money.emptyOwe} icon="wallet-outline" /> : q.data.owed.map((item) => <OwedCard key={item.eventId} item={item} />)}
            <SectionHeader title={t.money.owedToYou} />
            {q.data.owedToMe.length === 0 ? <EmptyState title={t.money.emptyOwed} icon="cash-outline" /> : q.data.owedToMe.map((item) => <OwedToMeCard key={item.eventId} item={item} />)}
          </>
        ) : null}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: Spacing.x4, gap: Spacing.x3, paddingBottom: Spacing.x8 },
  hostRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.x3 },
  flex: { flex: 1, gap: 2 },
  track: { height: 8, borderRadius: Radius.pill, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: Radius.pill },
  stats: { flexDirection: 'row', gap: Spacing.x5, flexWrap: 'wrap' },
  stat: { minWidth: 90, gap: 2 },
});
