import { computeSettlement, formatCents, selectPayers, SettlementInput, type PayerRule, type Signup } from '@badmintonsmash/shared';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useEvent, useFinalize, useSettlement } from '@/api/hooks';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { useDialog } from '@/components/Dialog';
import { EmptyState } from '@/components/EmptyState';
import { ErrorBanner } from '@/components/ErrorBanner';
import { FormSection } from '@/components/FormSection';
import { MoneyField } from '@/components/MoneyField';
import { Pill } from '@/components/Pill';
import { Screen } from '@/components/Screen';
import { SegmentedControl } from '@/components/SegmentedControl';
import { ListSkeleton } from '@/components/Skeleton';
import { StickyActionBar } from '@/components/StickyActionBar';
import { SwitchRow } from '@/components/SwitchRow';
import { Radius, Spacing, StickyBarHeight } from '@/constants/theme';
import { useScreenTitle } from '@/hooks/use-screen-title';
import { useTheme } from '@/hooks/use-theme';
import { useT } from '@/i18n';
import { errorDetail, errorMessage, issuesToFieldErrors } from '@/lib/errors';

function isHostView(s: Signup | { userId: string }): s is Signup {
  return 'partySize' in s;
}

type Mode = 'perPerson' | 'total';

/**
 * Settlement, per-person first: the host types what each player pays; "按总费用平摊" flips to
 * entering a total that is split equally. Posts the shared SettlementInput either way.
 */
export default function SettleScreen() {
  const t = useT();
  const theme = useTheme();
  const dialog = useDialog();
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useEvent(id);
  useScreenTitle(q.data ? `${t.settle.title} · ${q.data.event.title}` : undefined);
  const isHost = !!q.data?.me.isHost;
  const existing = useSettlement(id, isHost);
  const finalize = useFinalize(id);

  const [mode, setMode] = useState<Mode>('perPerson');
  const [perPersonCents, setPerPersonCents] = useState<number | undefined>();
  const [totalCents, setTotalCents] = useState<number | undefined>();
  const [payers, setPayers] = useState<PayerRule>('attended');
  const [includeLateCancels, setIncludeLateCancels] = useState<string[]>([]);
  const [hostShares, setHostShares] = useState(true);
  const [overrides, setOverrides] = useState<Record<string, number>>({});
  const [showOverrides, setShowOverrides] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [warnings, setWarnings] = useState<string[]>([]);
  const [seeded, setSeeded] = useState(false);

  const hostId = q.data?.event.hostId;
  const fixedCents = q.data?.event.fee.mode === 'fixed' ? q.data.event.fee.fixedAmountCents : undefined;

  // Seed once: existing settlement → its mode and amounts; fixed fee → per-person prefilled from the fee.
  useEffect(() => {
    if (seeded || existing.isLoading || !q.data) return;
    const s = existing.data;
    if (s) {
      const { [hostId ?? '']: hostOverride, ...rest } = s.overrides;
      setPayers(s.payers);
      setIncludeLateCancels(s.includeLateCancels);
      setHostShares(hostOverride !== 0);
      setOverrides(rest);
      setShowOverrides(Object.keys(rest).length > 0);
      if (s.perPlayerOverrideCents !== undefined) {
        setMode('perPerson');
        setPerPersonCents(s.perPlayerOverrideCents);
      } else {
        setMode('total');
        setTotalCents(s.totalCents);
        setPerPersonCents(s.perPlayerCents);
      }
    } else if (fixedCents !== undefined) {
      setMode('perPerson');
      setPerPersonCents(fixedCents);
    }
    setSeeded(true);
  }, [seeded, existing.isLoading, existing.data, q.data, hostId, fixedCents]);

  if (q.isLoading || (isHost && existing.isLoading)) {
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
  const { event, roster } = q.data;
  if (!isHost) {
    return (
      <Screen>
        <EmptyState title={t.event.notFound} icon="lock-closed-outline" />
      </Screen>
    );
  }
  const currency = event.fee.currency;
  const signups = roster.filter(isHostView);
  const canSettle = Date.now() >= Date.parse(event.startsAt) && event.status !== 'cancelled' && event.status !== 'draft';
  const lateCancels = signups.filter((s) => s.status === 'cancelled' && s.lateCancel);
  const rulePayers = selectPayers(signups, payers, includeLateCancels);
  const hostInPayers = hostId !== undefined && rulePayers.includes(hostId);
  /** A host who does not share is kept in the payer set with a 0 override (API contract), but excluded from the counts shown. */
  const effectiveOverrides: Record<string, number> = { ...overrides, ...(hostInPayers && !hostShares && hostId ? { [hostId]: 0 } : {}) };
  const payingIds = rulePayers.filter((uid) => effectiveOverrides[uid] !== 0);
  const payingCount = payingIds.length;
  const result = computeSettlement({
    courtCostCents: mode === 'total' ? totalCents ?? 0 : 0,
    shuttleCount: 0,
    shuttleUnitCostCents: 0,
    otherCostCents: 0,
    payerIds: rulePayers,
    perPlayerOverrideCents: mode === 'perPerson' ? perPersonCents ?? 0 : undefined,
    overrides: effectiveOverrides,
  });
  const perPersonShown = mode === 'perPerson' ? perPersonCents ?? 0 : result.perPlayerCents;
  const totalShown = mode === 'perPerson' ? (perPersonCents ?? 0) * payingCount : totalCents ?? 0;
  const byId = new Map(signups.map((s) => [s.userId, s]));

  const buildInput = () => {
    const candidate = {
      courtCostCents: mode === 'total' ? totalCents ?? 0 : 0,
      shuttleCount: 0,
      shuttleUnitCostCents: 0,
      otherCostCents: 0,
      payers,
      includeLateCancels,
      perPlayerOverrideCents: mode === 'perPerson' ? perPersonCents : undefined,
      overrides: effectiveOverrides,
    };
    const parsed = SettlementInput.safeParse(candidate);
    if (!parsed.success) {
      setErrors(issuesToFieldErrors(parsed.error.issues));
      return undefined;
    }
    setErrors({});
    return parsed.data;
  };

  const onFinalize = async () => {
    const input = buildInput();
    if (!input) return;
    if (payingCount === 0) {
      setErrors({ payers: t.settle.noPayers });
      return;
    }
    const ok = await dialog.confirm({ title: existing.data ? t.settle.refinalize : t.settle.finalize, message: t.settle.finalizeConfirm, confirmLabel: t.settle.finalize });
    if (!ok) return;
    finalize.mutate(input, {
      onSuccess: (r) => {
        setWarnings(r.warnings);
        dialog.toast(t.settle.finalized);
      },
      onError: (e) => dialog.toast(errorMessage(e)),
    });
  };

  const toggleLateCancel = (userId: string) => setIncludeLateCancels((prev) => (prev.includes(userId) ? prev.filter((u) => u !== userId) : [...prev, userId]));

  const summary = signups.reduce(
    (acc, s) => {
      if (s.amountOwedCents === undefined) return acc;
      if (s.paymentStatus === 'paid') acc.collected += s.amountOwedCents;
      else if (s.paymentStatus === 'waived') acc.waived += s.amountOwedCents;
      else acc.outstanding += s.amountOwedCents;
      return acc;
    },
    { collected: 0, outstanding: 0, waived: 0 },
  );

  return (
    <View style={styles.root}>
      <View style={[styles.pinned, { backgroundColor: theme.surface, borderBottomColor: theme.border }]}>
        <View style={styles.pinnedInner}>
          <View style={styles.flex}>
            <AppText variant="caption">{t.settle.totalLabel}</AppText>
            <AppText variant="title" tabular>
              {formatCents(totalShown, currency)}
            </AppText>
          </View>
          <View style={styles.pinnedStat}>
            <AppText variant="caption">{t.settle.payerCount}</AppText>
            <AppText variant="heading" tabular>
              {payingCount}
            </AppText>
          </View>
          <View style={styles.pinnedStat}>
            <AppText variant="caption">{t.settle.perPlayer}</AppText>
            <AppText variant="heading" tabular color="primary">
              {formatCents(perPersonShown, currency)}
            </AppText>
          </View>
        </View>
        {existing.data ? <Pill label={`${t.settle.finalized} · v${existing.data.version}`} variant="paid" small /> : null}
      </View>
      <Screen bottomInset={StickyBarHeight}>
        {!canSettle ? <ErrorBanner tone="info" message={t.settle.notYet} /> : null}
        {finalize.isError ? <ErrorBanner message={errorMessage(finalize.error)} detail={errorDetail(finalize.error)} /> : null}

        <FormSection title={t.settle.title}>
          {mode === 'perPerson' ? (
            <>
              <MoneyField label={t.settle.perPerson} cents={perPersonCents} onChangeCents={setPerPersonCents} currency={currency} error={errors.perPlayerOverrideCents} autoFocus={!existing.data && fixedCents === undefined} helper={fixedCents !== undefined && perPersonCents === fixedCents ? t.settle.fixedCaption : undefined} />
              <AppText variant="secondary" tabular>
                {t.settle.payersLine(payingCount, formatCents(totalShown, currency))}
              </AppText>
              <Button
                title={t.settle.splitTotal}
                variant="ghost"
                size="sm"
                onPress={() => {
                  setTotalCents(totalShown || undefined);
                  setMode('total');
                }}
              />
            </>
          ) : (
            <>
              <MoneyField label={t.settle.totalCost} cents={totalCents} onChangeCents={setTotalCents} currency={currency} error={errors.courtCostCents} autoFocus />
              <AppText variant="secondary" tabular>
                {t.settle.perPersonLine(formatCents(result.perPlayerCents, currency))}
                {result.surplusCents > 0 ? ` · ${t.settle.surplus} ${formatCents(result.surplusCents, currency)}` : ''}
              </AppText>
              <Button
                title={t.settle.perPersonInstead}
                variant="ghost"
                size="sm"
                onPress={() => {
                  setPerPersonCents(result.perPlayerCents || undefined);
                  setMode('perPerson');
                }}
              />
            </>
          )}
        </FormSection>

        <FormSection title={t.settle.payers}>
          <SegmentedControl
            options={[
              { value: 'attended', label: t.settle.payersAttended },
              { value: 'confirmed', label: t.settle.payersConfirmed },
            ]}
            value={payers}
            onChange={setPayers}
          />
          {hostInPayers ? <SwitchRow label={t.settle.hostShares} value={hostShares} onChange={setHostShares} /> : null}
          {lateCancels.length > 0 ? (
            <View style={styles.gap}>
              <AppText variant="label" color="text">
                {t.settle.includeLateCancels}
              </AppText>
              {lateCancels.map((s) => (
                <SwitchRow key={s.userId} label={s.displayName} value={includeLateCancels.includes(s.userId)} onChange={() => toggleLateCancel(s.userId)} />
              ))}
            </View>
          ) : null}
          {errors.payers ? (
            <AppText variant="caption" color="danger">
              {errors.payers}
            </AppText>
          ) : null}
        </FormSection>

        <Card>
          <SwitchRow label={t.settle.overrides} value={showOverrides} onChange={setShowOverrides} />
          {showOverrides ? (
            <View style={styles.gap}>
              {payingIds.map((uid) => (
                <View key={uid} style={styles.overrideRow}>
                  <AppText style={styles.flex} numberOfLines={1}>
                    {byId.get(uid)?.displayName ?? uid}
                  </AppText>
                  <View style={styles.overrideField}>
                    <MoneyField
                      cents={overrides[uid]}
                      onChangeCents={(v) =>
                        setOverrides((prev) => {
                          const next = { ...prev };
                          if (v === undefined) delete next[uid];
                          else next[uid] = v;
                          return next;
                        })
                      }
                      currency={currency}
                      placeholder={formatCents(perPersonShown, currency)}
                    />
                  </View>
                </View>
              ))}
            </View>
          ) : null}
        </Card>

        {warnings.length > 0 ? (
          <Card>
            <AppText variant="heading">{t.settle.warnings}</AppText>
            {warnings.map((w, i) => (
              <AppText key={i} variant="secondary">
                • {w}
              </AppText>
            ))}
          </Card>
        ) : null}

        {existing.data ? (
          <Card>
            <AppText variant="heading">{t.settle.summary}</AppText>
            <Line label={t.settle.collected} value={formatCents(summary.collected, currency)} />
            <Line label={t.settle.outstanding} value={formatCents(summary.outstanding, currency)} />
            <Line label={t.settle.waived} value={formatCents(summary.waived, currency)} />
            {signups
              .filter((s) => s.amountOwedCents !== undefined)
              .map((s) => (
                <View key={s.userId} style={[styles.payerRow, { borderColor: theme.border }]}>
                  <AppText style={styles.flex}>{s.displayName}</AppText>
                  <AppText variant="secondary" tabular>
                    {formatCents(s.amountOwedCents ?? 0, currency)}
                  </AppText>
                  <Pill
                    label={s.paymentStatus === 'paid' ? t.event.paid : s.paymentStatus === 'waived' ? t.event.waived : s.claimedPaidAt ? t.event.claimedPaid : t.event.unpaid}
                    variant={s.paymentStatus === 'paid' ? 'paid' : s.paymentStatus === 'waived' ? 'waived' : s.claimedPaidAt ? 'info' : 'unpaid'}
                    small
                  />
                </View>
              ))}
          </Card>
        ) : null}
      </Screen>
      <StickyActionBar helper={t.settle.perPersonLine(formatCents(perPersonShown, currency))} caption={t.settle.payersLine(payingCount, formatCents(totalShown, currency))}>
        <Button title={existing.data ? t.settle.refinalize : t.settle.finalize} onPress={() => void onFinalize()} loading={finalize.isPending} disabled={!canSettle} fullWidth />
      </StickyActionBar>
    </View>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.line}>
      <AppText variant="secondary">{label}</AppText>
      <AppText variant="bodyStrong" tabular>
        {value}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  pinned: { paddingHorizontal: Spacing.x4, paddingVertical: Spacing.x3, borderBottomWidth: StyleSheet.hairlineWidth, gap: Spacing.x2 },
  pinnedInner: { flexDirection: 'row', alignItems: 'flex-end', gap: Spacing.x4, width: '100%', maxWidth: 640, alignSelf: 'center' },
  pinnedStat: { alignItems: 'flex-end', gap: 2 },
  gap: { gap: Spacing.x2 },
  flex: { flex: 1 },
  line: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  overrideRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.x2 },
  overrideField: { width: 140 },
  payerRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.x2, borderTopWidth: StyleSheet.hairlineWidth, paddingVertical: Spacing.x2, borderRadius: Radius.sm },
});
