import { formatCents, formatDateTime, formatEventRange, sortRoster, spotsLeft, type PaymentStatus, type Signup } from '@badmintonsmash/shared';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { useAddSignup, useEvent, useHostUpdateSignup, useRemoveSignup } from '@/api/hooks';
import { AppText } from '@/components/AppText';
import { Avatar } from '@/components/Avatar';
import { BottomSheet, SheetOption } from '@/components/BottomSheet';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { useDialog } from '@/components/Dialog';
import { EmptyState } from '@/components/EmptyState';
import { ErrorBanner } from '@/components/ErrorBanner';
import { LevelChip } from '@/components/LevelChip';
import { ListRow } from '@/components/ListRow';
import { PaymentOptions } from '@/components/PaymentOptions';
import { Pill } from '@/components/Pill';
import { Screen } from '@/components/Screen';
import { SectionHeader } from '@/components/SectionHeader';
import { ListSkeleton } from '@/components/Skeleton';
import { TextField } from '@/components/TextField';
import { Spacing } from '@/constants/theme';
import { SegmentedControl } from '@/components/SegmentedControl';
import { useScreenTitle } from '@/hooks/use-screen-title';
import { dateLocale, useLocale, useT } from '@/i18n';
import { eventShareUrl } from '@/lib/env';
import { errorDetail, errorMessage } from '@/lib/errors';
import { rosterFeeLine } from '@/lib/feeText';
import { buildRosterText, rosterDisplayName, rosterName } from '@/lib/rosterText';
import { shareText } from '@/lib/share';

function isHostView(s: Signup | { userId: string }): s is Signup {
  return 'partySize' in s;
}

export default function RosterScreen() {
  const t = useT();
  const locale = useLocale();
  const dialog = useDialog();
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useEvent(id);
  useScreenTitle(q.data ? `${t.roster.title} · ${q.data.event.title}` : undefined);
  const hostUpdate = useHostUpdateSignup(id);
  const remove = useRemoveSignup(id);
  const add = useAddSignup(id);
  const [email, setEmail] = useState('');
  const [addMode, setAddMode] = useState<'name' | 'email'>('name');
  const [addName, setAddName] = useState('');
  const [selected, setSelected] = useState<Signup | undefined>();

  if (q.isLoading) {
    return (
      <Screen>
        <ListSkeleton />
      </Screen>
    );
  }
  if (q.isError || !q.data) {
    return (
      <Screen>
        <ErrorBanner message={errorMessage(q.error)} detail={errorDetail(q.error)} onRetry={() => void q.refetch()} />
      </Screen>
    );
  }
  const { event, roster, me } = q.data;
  if (!me.isHost) {
    return (
      <Screen>
        <EmptyState title={t.event.notFound} icon="lock-closed-outline" />
      </Screen>
    );
  }
  const signups = roster.filter(isHostView);
  const active = sortRoster(signups);
  const confirmed = active.filter((s) => s.status === 'confirmed');
  const waitlist = active.filter((s) => s.status === 'waitlisted');
  const gone = signups.filter((s) => s.status === 'cancelled' || s.status === 'removed').sort((a, b) => b.seq - a.seq);
  const currency = event.fee.currency;
  const mutationError = hostUpdate.error ?? remove.error ?? add.error;
  // Keep the sheet's subject fresh after a mutation.
  const current = selected ? signups.find((s) => s.userId === selected.userId) ?? selected : undefined;

  const setPayment = (s: Signup, status: PaymentStatus) => {
    hostUpdate.mutate({ userId: s.userId, input: { paymentStatus: status } }, { onSuccess: () => dialog.toast(t.common.saved) });
    setSelected(undefined);
  };
  const setAttendance = (s: Signup, attended: boolean) => {
    hostUpdate.mutate({ userId: s.userId, input: { attended } }, { onSuccess: () => dialog.toast(t.common.saved) });
    setSelected(undefined);
  };
  const onRemove = async (s: Signup) => {
    setSelected(undefined);
    const reason = await dialog.prompt({ title: `${t.roster.remove}: ${s.displayName}`, label: t.roster.removeReason, confirmLabel: t.roster.remove, destructive: true });
    if (reason === undefined) return;
    remove.mutate({ userId: s.userId, input: { reason: reason.trim() || undefined } });
  };

  const onShareRoster = async () => {
    const left = spotsLeft(event);
    const text = buildRosterText({
      title: event.title,
      dateLine: formatEventRange(event.startsAt, event.endsAt, event.timezone, dateLocale(locale)),
      venueLine: event.venue.name,
      addressLine: event.venue.address,
      feeLine: rosterFeeLine(event, t),
      confirmed: confirmed.map(rosterName),
      waitlist: waitlist.map((s) => s.displayName),
      summaryLine: left > 0 ? t.share.spotsLeft(left) : t.share.full(event.waitlistCount),
      footer: t.share.cta(eventShareUrl(event.eventId)),
    });
    const outcome = await shareText(text);
    if (outcome === 'copied') dialog.toast(t.common.copied);
  };

  const paymentPill = (s: Signup) => {
    if (s.amountOwedCents === undefined) return null;
    const amount = formatCents(s.amountOwedCents, currency);
    if (s.paymentStatus === 'paid') return <Pill label={`${t.event.paid} ${amount}`} variant="paid" small />;
    if (s.paymentStatus === 'waived') return <Pill label={t.event.waived} variant="waived" small />;
    if (s.claimedPaidAt) return <Pill label={`${t.event.claimedPaid}`} variant="info" small />;
    return <Pill label={`${t.event.unpaid} ${amount}`} variant="unpaid" small />;
  };

  const row = (s: Signup, trailing: string, tappable: boolean) => (
    <ListRow
      key={s.userId}
      divider
      leading={<Avatar userId={s.userId} name={s.displayName} size={40} />}
      title={rosterDisplayName(s)}
      subtitle={`${t.roster.joined} ${formatDateTime(s.joinedAt, event.timezone, dateLocale(locale))}${s.email ? ` · ${s.email}` : ''}${s.phone ? ` · ${s.phone}` : ''}${s.note ? ` · “${s.note}”` : ''}`}
      below={
        <View style={styles.pills}>
          <LevelChip level={s.skillLevel} small />
          {s.addedByHost ? <Pill label={t.roster.addedByHost} variant="neutral" small /> : null}
          {s.status === 'cancelled' ? <Pill label={t.roster.cancelled} small /> : null}
          {s.status === 'removed' ? <Pill label={t.roster.removed} small /> : null}
          {s.lateCancel ? <Pill label={t.roster.lateCancel} variant="warning" small /> : null}
          {paymentPill(s)}
        </View>
      }
      trailing={
        <>
          {s.status === 'confirmed' ? <Pill label={s.attended === false ? t.roster.noShow : t.roster.attended} variant={s.attended === false ? 'warning' : 'confirmed'} small /> : null}
          <AppText variant="caption" tabular>
            {trailing}
          </AppText>
        </>
      }
      chevron={tappable}
      onPress={tappable ? () => setSelected(s) : undefined}
      accessibilityLabel={`${s.displayName}, ${t.roster.rowActions}`}
    />
  );

  return (
    <Screen refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
      {mutationError ? <ErrorBanner message={errorMessage(mutationError)} detail={errorDetail(mutationError)} /> : null}
      <Button title={t.event.shareRosterShort} variant="tonal" icon={Platform.OS === 'web' ? 'copy-outline' : 'share-outline'} onPress={() => void onShareRoster()} fullWidth />

      <SectionHeader title={`${t.event.rosterTitle} · ${event.confirmedCount}/${event.capacity}`} caption={event.waitlistCount ? t.event.waitlisted(event.waitlistCount) : undefined} />
      <Card style={styles.group}>
        {confirmed.length === 0 ? <AppText variant="secondary" style={styles.empty}>{t.roster.noPlayers}</AppText> : confirmed.map((s, i) => row(s, `#${i + 1}`, true))}
      </Card>

      {waitlist.length > 0 ? (
        <>
          <SectionHeader title={`${t.event.waitlist} · ${waitlist.length}`} />
          <Card style={styles.group}>{waitlist.map((s, i) => row(s, t.roster.waitlistPos(i + 1), true))}</Card>
        </>
      ) : null}

      <SectionHeader title={t.roster.addPlayer} />
      <SegmentedControl
        options={[
          { value: 'name', label: t.roster.byName },
          { value: 'email', label: t.roster.byEmail },
        ]}
        value={addMode}
        onChange={setAddMode}
      />
      <View style={styles.addRow}>
        <View style={styles.flex}>
          {addMode === 'name' ? (
            <TextField value={addName} onChangeText={setAddName} maxLength={40} placeholder={t.guest.placeholder} accessibilityLabel={t.roster.byName} />
          ) : (
            <TextField value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" placeholder="player@example.com" accessibilityLabel={t.roster.addByEmail} />
          )}
        </View>
        <Button
          title={t.roster.add}
          size="md"
          loading={add.isPending}
          disabled={addMode === 'name' ? addName.trim().length < 1 : !email.includes('@')}
          onPress={() =>
            add.mutate(addMode === 'name' ? { displayName: addName.trim() } : { email: email.trim() }, {
              onSuccess: () => {
                setAddName('');
                setEmail('');
                dialog.toast(t.roster.added);
              },
            })
          }
        />
      </View>

      {gone.length > 0 ? (
        <>
          <SectionHeader title={`${t.roster.cancelled} / ${t.roster.removed}`} />
          <Card style={styles.group}>{gone.map((s) => row(s, '', s.amountOwedCents !== undefined))}</Card>
        </>
      ) : null}

      <BottomSheet visible={!!current} onClose={() => setSelected(undefined)} title={current?.displayName}>
        {current?.status === 'confirmed' ? (
          <>
            <SheetOption icon="checkmark-circle-outline" label={t.roster.attended} selected={current.attended !== false} onPress={() => setAttendance(current, true)} />
            <SheetOption icon="close-circle-outline" label={t.roster.noShow} selected={current.attended === false} onPress={() => setAttendance(current, false)} />
          </>
        ) : null}
        {current && (current.status === 'confirmed' || current.amountOwedCents !== undefined) ? <PaymentOptions signup={current} currency={currency} onSet={(status) => setPayment(current, status)} /> : null}
        {current && (current.status === 'confirmed' || current.status === 'waitlisted') ? <SheetOption icon="person-remove-outline" label={t.roster.remove} destructive onPress={() => void onRemove(current)} /> : null}
      </BottomSheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  group: { paddingVertical: Spacing.x1, gap: 0 },
  empty: { paddingVertical: Spacing.x3 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.x1, paddingTop: 2 },
  addRow: { flexDirection: 'row', gap: Spacing.x2, alignItems: 'flex-start' },
  flex: { flex: 1 },
});
