import {
  evaluateJoin,
  formatCents,
  formatDateTime,
  formatEventRange,
  isLateCancel,
  JOIN_REASON_TEXT,
  sortRoster,
  spotsLeft,
  type Signup,
  type SignupPublic,
} from '@badmintonsmash/shared';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, Platform, StyleSheet, View } from 'react-native';

import { useEvent, useEventAction, useHostUpdateSignup, useJoin, useLeave, useMoney, useUpdateMySignup } from '@/api/hooks';
import { isApiError } from '@/api/client';
import { useSession } from '@/auth/session';
import { useEnsureIdentity } from '@/auth/useEnsureIdentity';
import { AppText } from '@/components/AppText';
import { Avatar } from '@/components/Avatar';
import { BottomSheet, SheetOption } from '@/components/BottomSheet';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { useDialog } from '@/components/Dialog';
import { EmptyState } from '@/components/EmptyState';
import { ErrorBanner } from '@/components/ErrorBanner';
import { statusTone } from '@/components/EventCard';
import { Icon, type IconName } from '@/components/Icon';
import { IconButton } from '@/components/IconButton';
import { LanguageToggle } from '@/components/LanguageToggle';
import { LevelChip } from '@/components/LevelChip';
import { ListRow } from '@/components/ListRow';
import { PaymentHandlesList } from '@/components/PaymentHandlesList';
import { PaymentOptions } from '@/components/PaymentOptions';
import { Pill } from '@/components/Pill';
import { Screen } from '@/components/Screen';
import { SectionHeader } from '@/components/SectionHeader';
import { HeroSkeleton } from '@/components/Skeleton';
import { SpotsMeter } from '@/components/SpotsMeter';
import { StickyActionBar } from '@/components/StickyActionBar';
import { Tappable } from '@/components/Tappable';
import { TextField } from '@/components/TextField';
import { Radius, Spacing, StickyBarHeight } from '@/constants/theme';
import { useScreenTitle } from '@/hooks/use-screen-title';
import { useTheme } from '@/hooks/use-theme';
import { dateLocale, useLocale, useT } from '@/i18n';
import { env, eventShareUrl } from '@/lib/env';
import { errorDetail, errorMessage } from '@/lib/errors';
import { rosterFeeLine } from '@/lib/feeText';
import { buildRosterText, rosterDisplayName, rosterName } from '@/lib/rosterText';
import { shareLink, shareText } from '@/lib/share';

type RosterEntry = Signup | SignupPublic;
const AVATAR_PREVIEW = 8;

function isHostSignup(s: RosterEntry): s is Signup {
  return 'partySize' in s;
}

export default function EventDetailScreen() {
  const t = useT();
  const locale = useLocale();
  const theme = useTheme();
  const dialog = useDialog();
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useEvent(id);
  useScreenTitle(q.data?.event.title, { header: false });
  const money = useMoney();
  const join = useJoin(id);
  const leave = useLeave(id);
  const action = useEventAction(id);
  const updateMine = useUpdateMySignup(id);
  const hostUpdate = useHostUpdateSignup(id);
  const { session } = useSession();
  const [paySheet, setPaySheet] = useState<string | undefined>();
  const ensure = useEnsureIdentity();
  const [note, setNote] = useState('');
  const [nickname, setNickname] = useState('');
  const [guestBusy, setGuestBusy] = useState(false);
  const [guestError, setGuestError] = useState<string | undefined>();
  const [sheet, setSheet] = useState(false);
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    setNote(q.data?.me.signup?.note ?? '');
  }, [q.data?.me.signup?.note]);

  // Share-link visitors have no history: back goes to Explore (signed out) or Home, never to sign-in.
  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace(session.status === 'signedIn' ? '/' : '/explore');
  };
  const backButton = () => <IconButton name="arrow-back" accessibilityLabel={t.nav.back} onPress={goBack} />;

  if (q.isLoading) {
    return (
      <Screen>
        <Stack.Screen options={{ title: '', headerLeft: backButton }} />
        <HeroSkeleton />
      </Screen>
    );
  }
  if (q.isError || !q.data) {
    const notFound = isApiError(q.error, 'not_found');
    return (
      <Screen>
        <Stack.Screen options={{ title: '', headerLeft: backButton }} />
        {notFound ? <EmptyState title={t.event.notFound} icon="alert-circle-outline" actionTitle={t.common.goHome} onAction={goBack} /> : <ErrorBanner message={errorMessage(q.error)} detail={errorDetail(q.error)} onRetry={() => void q.refetch()} />}
      </Screen>
    );
  }

  const { event, roster, me, host, publicView } = q.data;
  const sorted = sortRoster<RosterEntry>(roster);
  const confirmed = sorted.filter((s) => s.status === 'confirmed');
  const waitlist = sorted.filter((s) => s.status === 'waitlisted');
  const mine = me.signup;
  const amSignedUp = mine?.status === 'confirmed' || mine?.status === 'waitlisted';
  const evaluation = evaluateJoin(event);
  const left = spotsLeft(event);
  const owed = money.data?.owed.find((o) => o.eventId === event.eventId);
  const busy = join.isPending || leave.isPending || action.isPending;
  const actionError = join.error ?? leave.error ?? action.error ?? updateMine.error ?? hostUpdate.error;
  const currency = event.fee.currency;
  /** Payment tracking is live for fixed fees, estimates, and finalised settlements. */
  const feeApplies = event.fee.mode === 'fixed' || event.fee.estimateCents !== undefined || !!event.settlement;
  const payers = me.isHost
    ? roster.filter(isHostSignup).filter((s) => s.status === 'confirmed' || (s.status === 'cancelled' && s.lateCancel && s.amountOwedCents !== undefined)).sort((a, b) => a.seq - b.seq)
    : [];
  const payCounts = payers.reduce(
    (acc, s) => {
      if (s.paymentStatus === 'paid') acc.paid += 1;
      else if (s.paymentStatus === 'waived') acc.waived += 1;
      else if (s.claimedPaidAt) acc.claimed += 1;
      else acc.unpaid += 1;
      return acc;
    },
    { paid: 0, claimed: 0, unpaid: 0, waived: 0 },
  );
  const currentPay = paySheet ? payers.find((s) => s.userId === paySheet) : undefined;
  const paymentPill = (s: { paymentStatus?: string; claimedPaidAt?: string }) =>
    s.paymentStatus === 'paid' ? (
      <Pill label={t.event.paid} variant="paid" small icon="checkmark-circle" />
    ) : s.paymentStatus === 'waived' ? (
      <Pill label={t.event.waived} variant="waived" small />
    ) : s.claimedPaidAt ? (
      <Pill label={t.event.pendingConfirm} variant="info" small icon="time-outline" />
    ) : (
      <Pill label={t.event.unpaidShort} variant="unpaid" small />
    );
  const markPaid = (s: Signup) => hostUpdate.mutate({ userId: s.userId, input: { paymentStatus: 'paid' } }, { onSuccess: () => dialog.toast(`${s.displayName} · ${t.event.markedPaid}`) });
  const setPayment = (s: Signup, status: 'paid' | 'unpaid' | 'waived') => {
    hostUpdate.mutate({ userId: s.userId, input: { paymentStatus: status } });
    setPaySheet(undefined);
  };
  const settlementDone = !!event.settlement;
  const started = Date.now() >= Date.parse(event.startsAt);
  const canSettle = me.isHost && started && event.status !== 'cancelled' && event.status !== 'draft';
  const mapHref =
    event.venue.mapUrl ??
    (event.venue.lat !== undefined && event.venue.lng !== undefined
      ? `https://www.google.com/maps/search/?api=1&query=${event.venue.lat},${event.venue.lng}${event.venue.placeId ? `&query_place_id=${encodeURIComponent(event.venue.placeId)}` : ''}`
      : undefined);
  const url = eventShareUrl(event.eventId);
  const dateLine = formatEventRange(event.startsAt, event.endsAt, event.timezone, dateLocale(locale));

  const feeText = (() => {
    const c = event.fee.currency;
    const settledCents = event.settledPerPlayerCents ?? event.settlement?.perPlayerCents;
    if (settledCents !== undefined) return t.event.feeFinalized(formatCents(settledCents, c));
    if (event.fee.mode === 'fixed' && event.fee.fixedAmountCents !== undefined) return t.event.feeFixed(formatCents(event.fee.fixedAmountCents, c));
    if (event.fee.estimateCents !== undefined) return t.event.feeEstimate(formatCents(event.fee.estimateCents, c));
    return t.event.feeSettleAfter;
  })();
  const spotsHelper = left > 0 ? t.event.spotsHelper(left) : event.waitlistCount > 0 ? t.share.full(event.waitlistCount) : t.event.full;
  const joinLabel = evaluation.wouldWaitlist ? t.event.joinWaitlist : t.event.join;
  const cannotJoinReason = me.cannotJoinCode ? t.event.cannotJoin[me.cannotJoinCode] : me.cannotJoinReason ?? (evaluation.reason ? JOIN_REASON_TEXT[evaluation.reason] : undefined);
  const removed = me.cannotJoinCode === 'removed' || mine?.status === 'removed';
  const cancelled = event.status === 'cancelled';
  const settledShare = event.settledPerPlayerCents;
  const mismatch = (s: { paymentStatus?: string; amountOwedCents?: number }) =>
    settledShare !== undefined && s.paymentStatus === 'paid' && s.amountOwedCents !== undefined && s.amountOwedCents !== settledShare
      ? t.event.paidMismatch(formatCents(s.amountOwedCents, currency), formatCents(settledShare, currency))
      : undefined;

  const rosterText = () =>
    buildRosterText({
      title: event.title,
      dateLine,
      venueLine: event.venue.name,
      addressLine: event.venue.address,
      feeLine: rosterFeeLine(event, t),
      confirmed: confirmed.map(rosterName),
      waitlist: waitlist.map((s) => s.displayName),
      summaryLine: left > 0 ? t.share.spotsLeft(left) : t.share.full(event.waitlistCount),
      footer: t.share.cta(url),
    });

  // Nickname-first: ensure an identity (guest if needed) and then join. Used by the card, the sticky bar and the signed-in button.
  const joinAsNeeded = async (presetNickname?: string) => {
    setGuestBusy(true);
    setGuestError(undefined);
    try {
      const ok = await ensure(presetNickname);
      if (!ok) return;
      const r = await join.mutateAsync({});
      dialog.toast(r.position ? t.event.youAreWaitlisted(r.position) : t.event.youAreIn);
    } catch (e) {
      setGuestError(errorMessage(e));
    } finally {
      setGuestBusy(false);
    }
  };
  const onJoin = () => void joinAsNeeded();
  const claimPaid = async () => {
    if (!(await ensure())) return;
    updateMine.mutate({ claimedPaid: true }, { onSuccess: () => void money.refetch() });
  };
  const saveNote = async () => {
    if (!(await ensure())) return;
    updateMine.mutate({ note: note.trim() }, { onSuccess: () => dialog.toast(t.common.saved) });
  };

  const onLeave = async () => {
    const late = mine?.status === 'confirmed' && isLateCancel(event);
    const ok = await dialog.confirm({ title: t.event.leave, message: late ? `${t.event.leaveConfirm}\n\n${t.event.lateCancelWarning}` : t.event.leaveConfirm, confirmLabel: t.event.leaveConfirmCta, cancelLabel: t.nav.back, destructive: true });
    if (ok) leave.mutate();
  };

  /** Every host action: pending state on the sheet, toast on success, the API message on failure. */
  const runAction = (vars: Parameters<typeof action.mutate>[0], onDone?: () => void) =>
    action.mutate(vars, {
      onSuccess: () => {
        dialog.toast(t.event.actionDone);
        onDone?.();
      },
      onError: (e) => dialog.toast(errorMessage(e)),
    });

  const onCancelEvent = async () => {
    setSheet(false);
    const ok = await dialog.confirm({ title: t.event.cancel, message: t.event.cancelConfirm, confirmLabel: t.event.cancelConfirmCta, cancelLabel: t.nav.back, destructive: true });
    if (!ok) return;
    const reason = await dialog.prompt({ title: t.event.cancelReason, confirmLabel: t.common.confirm });
    action.mutate(
      { action: 'cancel', body: { reason: reason?.trim() || undefined } },
      {
        onSuccess: () => {
          dialog.toast(t.event.cancelledToast);
          router.replace('/');
        },
        onError: (e) => dialog.toast(errorMessage(e)),
      },
    );
  };

  const onShare = async () => {
    if (me.isHost) {
      router.push({ pathname: '/e/[id]/share', params: { id: event.eventId } });
      return;
    }
    const outcome = await shareLink(url, event.title);
    if (outcome === 'copied') dialog.toast(t.common.copied);
  };

  const onCopyRoster = async () => {
    const outcome = await shareText(rosterText());
    if (outcome === 'copied') dialog.toast(t.common.copied);
  };


  const hostAction = (fn: () => void) => () => {
    setSheet(false);
    fn();
  };
  const hostOptions: Array<{ icon: IconName; label: string; onPress: () => void; destructive?: boolean }> = [
    ...(event.status === 'draft' ? [{ icon: 'checkmark-circle-outline' as IconName, label: t.event.publish, onPress: hostAction(() => runAction({ action: 'publish' })) }] : []),
    { icon: 'create-outline', label: t.event.edit, onPress: hostAction(() => router.push({ pathname: '/e/[id]/edit', params: { id: event.eventId } })) },
    ...(event.status === 'open' ? [{ icon: 'lock-closed-outline' as IconName, label: t.event.closeSignups, onPress: hostAction(() => runAction({ action: 'close' })) }] : []),
    ...(event.status === 'closed' && !started ? [{ icon: 'lock-open-outline' as IconName, label: t.event.reopenSignups, onPress: hostAction(() => runAction({ action: 'reopen' })) }] : []),
    { icon: 'people-outline', label: t.event.rosterManage, onPress: hostAction(() => router.push({ pathname: '/e/[id]/roster', params: { id: event.eventId } })) },
    ...(canSettle ? [{ icon: 'calculator-outline' as IconName, label: settlementDone ? t.settle.refinalize : t.event.settle, onPress: hostAction(() => router.push({ pathname: '/e/[id]/settle', params: { id: event.eventId } })) }] : []),
    ...((event.status === 'open' || event.status === 'closed') && started ? [{ icon: 'checkmark-circle-outline' as IconName, label: t.event.complete, onPress: hostAction(() => runAction({ action: 'complete' })) }] : []),
    { icon: 'duplicate-outline', label: t.event.duplicate, onPress: hostAction(() => router.push({ pathname: '/events/new', params: { duplicateOf: event.eventId } })) },
    { icon: 'share-social-outline', label: t.event.shareRosterShort, onPress: hostAction(() => router.push({ pathname: '/e/[id]/share', params: { id: event.eventId } })) },
    ...(event.status !== 'cancelled' && event.status !== 'completed' ? [{ icon: 'ban-outline' as IconName, label: t.event.cancel, onPress: () => void onCancelEvent(), destructive: true }] : []),
  ];

  const stickyBar = (() => {
    if (cancelled && !me.isHost) {
      return <StickyActionBar helper={t.event.status.cancelled} caption={feeText} />;
    }
    if (publicView) {
      return (
        <StickyActionBar helper={spotsHelper} caption={evaluation.canJoin ? undefined : cannotJoinReason}>
          <Button title={joinLabel} onPress={() => void joinAsNeeded(nickname.trim().length >= 2 ? nickname : undefined)} loading={guestBusy} disabled={!evaluation.canJoin || guestBusy} fullWidth />
        </StickyActionBar>
      );
    }
    if (me.isHost) {
      return (
        <StickyActionBar helper={spotsHelper} caption={feeText}>
          {canSettle ? (
            <Button title={settlementDone ? t.settle.refinalize : t.event.settle} icon="calculator-outline" onPress={() => router.push({ pathname: '/e/[id]/settle', params: { id: event.eventId } })} fullWidth />
          ) : (
            <Button title={t.event.edit} icon="create-outline" onPress={() => router.push({ pathname: '/e/[id]/edit', params: { id: event.eventId } })} fullWidth />
          )}
        </StickyActionBar>
      );
    }
    if (amSignedUp) {
      const status = mine?.status === 'confirmed' ? t.event.joinedHelper : t.event.youAreWaitlisted(me.position ?? 1);
      return (
        <StickyActionBar
          helper={
            <View style={styles.helperStack}>
              <AppText variant="bodyStrong" numberOfLines={1}>{`${status} · ${event.confirmedCount}/${event.capacity}`}</AppText>
              <Button title={t.event.leave} variant="ghostDestructive" size="sm" onPress={() => void onLeave()} loading={leave.isPending} disabled={busy} style={styles.helperCancel} />
            </View>
          }
          caption={feeText}>
          <Button title={Platform.OS === 'web' ? t.event.copyRoster : t.event.shareRosterShort} icon={Platform.OS === 'web' ? 'copy-outline' : 'share-outline'} onPress={() => void onCopyRoster()} fullWidth />
        </StickyActionBar>
      );
    }
    // A removed player cannot re-join (API 409): show the reason instead of a button.
    if (removed && !me.canJoin) {
      return <StickyActionBar helper={cannotJoinReason ?? t.event.closedHelper} caption={feeText} />;
    }
    const helper = !me.canJoin ? cannotJoinReason ?? t.event.closedHelper : evaluation.wouldWaitlist ? t.event.fullHelper : spotsHelper;
    return (
      <StickyActionBar helper={helper} caption={feeText}>
        <Button title={joinLabel} onPress={onJoin} loading={join.isPending || guestBusy} disabled={!me.canJoin || busy || guestBusy} fullWidth />
      </StickyActionBar>
    );
  })();

  const avatarRow = (list: RosterEntry[]) => (
    <Tappable onPress={() => setShowAll(true)} accessibilityLabel={t.event.showAll(list.length)} pressScale={false} style={styles.avatarRow}>
      {list.slice(0, AVATAR_PREVIEW).map((s, i) => (
        <View key={s.userId} style={[styles.avatarWrap, i > 0 && styles.avatarOverlap, { borderColor: theme.bg }]}>
          <Avatar userId={s.userId} name={s.displayName} size={36} />
        </View>
      ))}
      {list.length > AVATAR_PREVIEW ? (
        <View style={[styles.avatarWrap, styles.avatarOverlap, styles.more, { borderColor: theme.bg, backgroundColor: theme.surfaceAlt }]}>
          <AppText variant="caption" tabular>
            +{list.length - AVATAR_PREVIEW}
          </AppText>
        </View>
      ) : null}
      <Icon name="chevron-forward" size={18} color={theme.textTertiary} />
    </Tappable>
  );

  const rosterRow = (s: RosterEntry, trailing: string) => {
    const hostView = s as Partial<Signup>;
    return (
      <ListRow
        key={s.userId}
        leading={<Avatar userId={s.userId} name={s.displayName} size={36} />}
        title={rosterDisplayName(s)}
        below={
          s.skillLevel || s.addedByHost || hostView.attended === false ? (
            <View style={styles.pills}>
              <LevelChip level={s.skillLevel} small />
              {s.addedByHost ? <Pill label={t.roster.addedByHost} variant="neutral" small /> : null}
              {hostView.attended === false ? <Pill label={t.roster.noShow} variant="warning" small /> : null}
            </View>
          ) : undefined
        }
        trailing={
          <AppText variant="caption" tabular color={s.userId === mine?.userId ? 'primary' : 'textSecondary'}>
            {trailing}
          </AppText>
        }
        divider
      />
    );
  };

  return (
    <View style={styles.root}>
      <Stack.Screen
        options={{
          title: event.title,
          headerLeft: backButton,
          headerRight: () => (
            <View style={styles.headerRight}>
              <IconButton name="share-outline" accessibilityLabel={t.common.share} onPress={() => void onShare()} />
              {me.isHost ? <IconButton name="ellipsis-horizontal" accessibilityLabel={t.event.moreActions} onPress={() => setSheet(true)} /> : null}
              <LanguageToggle />
            </View>
          ),
        }}
      />
      <Screen bottomInset={StickyBarHeight}>
        {actionError ? <ErrorBanner message={errorMessage(actionError)} detail={errorDetail(actionError)} /> : null}
        {guestError ? <ErrorBanner message={guestError} /> : null}
        {cancelled ? <ErrorBanner message={t.event.cancelledBanner} /> : null}

        <View style={styles.hero}>
          <View style={styles.pillRow}>
            {event.status !== 'open' ? <Pill label={t.event.status[event.status]} variant={statusTone(event.status)} /> : null}
            {mine?.status === 'confirmed' ? <Pill label={t.event.youAreIn} variant="confirmed" icon="checkmark-circle-outline" /> : null}
            {mine?.status === 'waitlisted' && me.position ? <Pill label={t.event.youAreWaitlisted(me.position)} variant="waitlist" /> : null}
            <LevelChip level={event.level} />
            {me.isHost ? <Pill label={event.visibility === 'public' ? t.event.visibilityPublicPill : t.event.visibilityLinkPill} variant={event.visibility === 'public' ? 'confirmed' : 'neutral'} small /> : null}
          </View>
          <AppText variant="display">{event.title}</AppText>
          <View style={styles.iconRow}>
            <Icon name="calendar-outline" size={20} />
            <AppText style={styles.flex}>{dateLine}</AppText>
          </View>
          <View style={styles.iconRow}>
            <Icon name="location-outline" size={20} />
            <View style={styles.flex}>
              <AppText>{event.venue.name}</AppText>
              {event.venue.address ? <AppText variant="caption">{event.venue.address}</AppText> : null}
              {mapHref ? <Button title={t.event.openMap} variant="ghost" size="sm" icon="map-outline" onPress={() => void Linking.openURL(mapHref)} style={styles.inline} /> : null}
            </View>
          </View>
          <View style={styles.iconRow}>
            <Avatar userId={host?.userId ?? event.hostId} name={host?.displayName ?? event.hostDisplayName} size={28} />
            <AppText style={styles.flex}>
              {host?.displayName ?? event.hostDisplayName}
              <AppText variant="caption"> · {t.event.hostedBy}</AppText>
            </AppText>
          </View>
          <SpotsMeter confirmed={event.confirmedCount} capacity={event.capacity} waitlist={event.waitlistCount} size="md" />
        </View>

        {amSignedUp ? (
          <Card>
            <View style={styles.rowBetween}>
              <AppText variant="heading">{t.event.mySignup}</AppText>
              {mine?.status === 'confirmed' ? (
                <Pill label={t.event.youAreIn} variant="confirmed" icon="checkmark-circle-outline" />
              ) : (
                <Pill label={t.event.youAreWaitlisted(me.position ?? 1)} variant="waitlist" />
              )}
            </View>
            {feeApplies && mine?.status === 'confirmed' ? (
              <View style={styles.payBlock}>
                {mine.amountOwedCents !== undefined && mine.paymentStatus !== 'paid' && mine.paymentStatus !== 'waived' ? (
                  <AppText variant="bodyStrong" tabular>
                    {t.event.youOwe(formatCents(mine.amountOwedCents, currency))}
                  </AppText>
                ) : null}
                {mismatch(mine) ? <AppText variant="caption" color="warning">{mismatch(mine)}</AppText> : null}
                {mine.paymentStatus === 'paid' ? (
                  <Pill label={t.event.paid} variant="paid" icon="checkmark-circle" />
                ) : mine.paymentStatus === 'waived' ? (
                  <Pill label={t.event.waived} variant="waived" />
                ) : mine.claimedPaidAt ? (
                  <Pill label={t.event.claimedPaid} variant="info" icon="time-outline" />
                ) : (
                  <Button title={`${t.event.iPaid} ✅`} variant="tonal" size="md" fullWidth loading={updateMine.isPending} onPress={() => void claimPaid()} />
                )}
              </View>
            ) : null}
            <TextField label={t.event.myNote} value={note} onChangeText={setNote} maxLength={200} optional={t.common.optional} placeholder={t.event.note} />
            {note !== (mine?.note ?? '') ? <Button title={t.common.save} size="sm" variant="tonal" loading={updateMine.isPending} onPress={() => void saveNote()} /> : null}
            <Button title={t.event.leave} variant="ghostDestructive" icon="close-circle-outline" fullWidth onPress={() => void onLeave()} loading={leave.isPending} disabled={busy} />
            <AppText variant="caption" align="center">
              {t.event.leaveHint}
            </AppText>
          </Card>
        ) : null}

        {publicView && !cancelled ? (
          <Card>
            <AppText variant="heading">{t.guest.title}</AppText>
            <AppText variant="secondary">{t.guest.hint}</AppText>
            <TextField value={nickname} onChangeText={setNickname} placeholder={t.guest.placeholder} maxLength={40} autoCapitalize="words" onSubmitEditing={() => void joinAsNeeded(nickname)} editable={!guestBusy} />
            <Button title={joinLabel} onPress={() => void joinAsNeeded(nickname)} loading={guestBusy} disabled={!evaluation.canJoin || guestBusy || nickname.trim().length < 2} fullWidth />
            {!evaluation.canJoin && cannotJoinReason ? <AppText variant="caption">{cannotJoinReason}</AppText> : null}
            <Button title={t.guest.haveAccount} variant="ghost" size="sm" onPress={() => router.push({ pathname: '/(auth)/sign-in', params: { redirect: `/e/${event.eventId}` } })} />
          </Card>
        ) : null}

        {event.description ? <AppText>{event.description}</AppText> : null}

        {me.isHost && feeApplies ? (
          <>
            <SectionHeader title={t.event.collect} caption={`${t.event.collected} ${payCounts.paid} · ${t.event.pendingConfirm} ${payCounts.claimed} · ${t.event.unpaidShort} ${payCounts.unpaid}`} />
            <Card style={styles.group}>
              {payers.length === 0 ? (
                <AppText variant="secondary" style={styles.emptyRow}>
                  {t.roster.noPlayers}
                </AppText>
              ) : (
                payers.map((s, i) => (
                  <ListRow
                    key={s.userId}
                    divider={i > 0}
                    leading={<Avatar userId={s.userId} name={s.displayName} size={36} />}
                    title={s.displayName}
                    subtitle={mismatch(s) ?? (s.status === 'cancelled' ? t.roster.lateCancel : undefined)}
                    trailing={
                      <View style={styles.payTrailing}>
                        {mismatch(s) ? <Button title={t.event.revertPaid} variant="ghostDestructive" size="sm" onPress={() => setPayment(s, 'unpaid')} /> : null}
                        {s.amountOwedCents !== undefined ? (
                          <AppText variant="bodyStrong" tabular>
                            {formatCents(s.amountOwedCents, currency)}
                          </AppText>
                        ) : null}
                        {paymentPill(s)}
                        <IconButton name="chevron-forward" accessibilityLabel={`${s.displayName}, ${t.roster.setPayment}`} size={18} onPress={() => setPaySheet(s.userId)} />
                      </View>
                    }
                    onPress={s.paymentStatus === 'paid' || s.paymentStatus === 'waived' ? () => setPaySheet(s.userId) : () => markPaid(s)}
                    onLongPress={() => setPaySheet(s.userId)}
                    accessibilityLabel={`${s.displayName}, ${s.paymentStatus === 'paid' ? t.roster.setPayment : t.event.markPaid}`}
                  />
                ))
              )}
            </Card>
          </>
        ) : null}

        <SectionHeader title={`${t.event.rosterTitle} · ${event.confirmedCount}/${event.capacity}`} caption={event.waitlistCount ? t.event.waitlisted(event.waitlistCount) : undefined} action={showAll && !publicView ? { label: t.event.showLess, onPress: () => setShowAll(false) } : undefined} />
        {publicView ? (
          <AppText variant="secondary">{t.event.publicCounts(event.confirmedCount, event.capacity, event.waitlistCount)}</AppText>
        ) : sorted.length === 0 ? (
          <AppText variant="secondary">{t.roster.noPlayers}</AppText>
        ) : !showAll ? (
          avatarRow(sorted)
        ) : (
          <Card style={styles.group}>
            {confirmed.map((s, i) => rosterRow(s, `#${i + 1}`))}
            {waitlist.length > 0 ? (
              <AppText variant="label" style={styles.waitlistLabel}>
                {t.event.waitlist} · {waitlist.length}
              </AppText>
            ) : null}
            {waitlist.map((s, i) => rosterRow(s, t.roster.waitlistPos(i + 1)))}
          </Card>
        )}

        <SectionHeader title={t.event.details} />
        <Card style={styles.group}>
          <ListRow leading="cash-outline" title={feeText} />
          {event.shuttleBrand ? <ListRow divider leading="tennisball-outline" title={`${t.level.shuttles}: ${event.shuttleBrand}`} /> : null}
          {event.courts ? <ListRow divider leading="grid-outline" title={t.event.courts(event.courts)} /> : null}
          {event.signupClosesAt ? <ListRow divider leading="time-outline" title={t.event.signupsClose(formatDateTime(event.signupClosesAt, event.timezone, dateLocale(locale)))} /> : null}
          {event.cancelDeadlineHours ? <ListRow divider leading="alert-circle-outline" title={t.event.cancelDeadline(event.cancelDeadlineHours)} /> : null}
          {owed ? (
            <View style={[styles.owed, { borderTopColor: theme.border }]}>
              <Pill
                label={owed.paymentStatus === 'paid' ? t.event.paid : owed.paymentStatus === 'waived' ? t.event.waived : owed.claimedPaidAt ? t.event.claimedPaid : t.event.youOwe(formatCents(owed.amountOwedCents, owed.currency))}
                variant={owed.paymentStatus === 'paid' ? 'paid' : owed.paymentStatus === 'waived' ? 'waived' : owed.claimedPaidAt ? 'info' : 'unpaid'}
              />
            </View>
          ) : null}
          {host?.paymentHandles ? (
            <View style={[styles.handles, { borderTopColor: theme.border }]}>
              <PaymentHandlesList handles={host.paymentHandles} title={t.event.paymentHandles} />
            </View>
          ) : feeApplies && !amSignedUp && !me.isHost && !cancelled ? (
            <AppText variant="caption" style={styles.handles}>
              {t.event.handlesAfterJoin}
            </AppText>
          ) : null}
        </Card>

        {env.devAuth ? <AppText variant="caption">dev · {event.eventId}</AppText> : null}
      </Screen>
      {stickyBar}
      <BottomSheet visible={!!currentPay} onClose={() => setPaySheet(undefined)} title={currentPay?.displayName}>
        {currentPay ? <PaymentOptions signup={currentPay} currency={currency} onSet={(status) => setPayment(currentPay, status)} /> : null}
      </BottomSheet>
      <BottomSheet visible={sheet} onClose={() => setSheet(false)} title={t.event.hostSheetTitle}>
        {hostOptions.map((o) => (
          <SheetOption key={o.label} icon={o.icon} label={o.label} onPress={o.onPress} destructive={o.destructive} disabled={busy} />
        ))}
      </BottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  headerRight: { flexDirection: 'row', alignItems: 'center' },
  hero: { gap: Spacing.x3 },
  pillRow: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.x2 },
  iconRow: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.x3 },
  flex: { flex: 1 },
  inline: { alignSelf: 'flex-start', paddingHorizontal: 0, minHeight: 32 },
  avatarRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: Spacing.x1, minHeight: 44 },
  avatarWrap: { borderWidth: 2, borderRadius: Radius.pill },
  avatarOverlap: { marginLeft: -8 },
  more: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  group: { paddingVertical: Spacing.x1, gap: 0 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.x1, paddingTop: 2 },
  waitlistLabel: { paddingTop: Spacing.x3, paddingBottom: Spacing.x1 },
  owed: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: Spacing.x3, gap: Spacing.x2, alignItems: 'flex-start' },
  handles: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: Spacing.x2 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.x2, flexWrap: 'wrap' },
  helperStack: { gap: 0, alignItems: 'flex-start' },
  payBlock: { gap: Spacing.x2 },
  payTrailing: { flexDirection: 'row', alignItems: 'center', gap: Spacing.x2 },
  emptyRow: { paddingVertical: Spacing.x3 },
  helperCancel: { minHeight: 32, paddingHorizontal: 0 },
});
