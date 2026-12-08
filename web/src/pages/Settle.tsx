import { SettlementInput, computeSettlement, selectPayers, type Signup, type SignupPublic } from '@badmintonsmash/shared';
import { useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';

import { useEvent, useFinalize, useHostUpdateSignup, useSettlement } from '@/api/hooks';
import { hostShareStatus } from '@/components/PaymentCard';
import { StickyBar } from '@/components/StickyBar';
import { useToast } from '@/components/Toast';
import { Banner, Button, Card, Check, Field, Segmented, Spinner } from '@/components/ui';
import { useLocale, useT } from '@/i18n';
import { errorMessage, issuesToFieldErrors } from '@/lib/errors';
import { centsToInput, formatCents, formatDateTime, parseMoney } from '@/lib/format';

function isFull(s: Signup | SignupPublic): s is Signup {
  return 'partySize' in s;
}

/**
 * Settlement = one total for the session, split evenly among the paying players. The API still
 * stores a court/shuttle/other breakdown, so the total goes in as the court cost with zero shuttles.
 * The host pays a share like any attendee unless they waive their own row ("not paying a share").
 */
export function SettlePage() {
  const t = useT();
  const locale = useLocale();
  const toast = useToast();
  const { id = '' } = useParams();
  const q = useEvent(id);
  const isHost = q.data?.kind === 'detail' && q.data.detail.me.isHost;
  const existing = useSettlement(id, isHost);
  const finalize = useFinalize(id);
  const hostUpdate = useHostUpdateSignup(id);
  const [total, setTotal] = useState('');
  const [payers, setPayers] = useState<'attended' | 'confirmed'>('attended');
  const [includeLate, setIncludeLate] = useState<string[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [seeded, setSeeded] = useState(false);

  const settlement = existing.data ?? undefined;
  if (settlement && !seeded) {
    setSeeded(true);
    setTotal(centsToInput(settlement.totalCents));
    setPayers(settlement.payers);
    setIncludeLate(settlement.includeLateCancels);
  }

  const detail = q.data?.kind === 'detail' ? q.data.detail : undefined;
  const roster = useMemo(() => (detail ? detail.roster.filter(isFull) : []), [detail]);
  // The host-share switch shows the requested state until the refetched roster agrees, so it flips on tap, not after the round-trip.
  const [hostWaivedOverride, setHostWaivedOverride] = useState<boolean | undefined>(undefined);
  const rosterHostWaived = detail ? roster.some((s) => s.userId === detail.event.hostId && s.paymentStatus === 'waived') : undefined;
  useEffect(() => {
    if (hostWaivedOverride !== undefined && rosterHostWaived === hostWaivedOverride) setHostWaivedOverride(undefined);
  }, [rosterHostWaived, hostWaivedOverride]);

  if (q.isPending || (isHost && existing.isPending)) return <Spinner />;
  if (q.error) return <Banner tone="error">{errorMessage(q.error)}</Banner>;
  if (!detail || !detail.me.isHost) return <Navigate to={`/e/${id}`} replace />;
  const { event } = detail;
  const currency = event.fee.currency;
  const started = Date.parse(event.startsAt) <= Date.now();
  const lateCancels = roster.filter((s) => s.status === 'cancelled' && s.lateCancel);
  const hostRow = roster.find((s) => s.userId === event.hostId && s.status === 'confirmed');
  const serverHostWaived = hostRow?.paymentStatus === 'waived';
  const hostWaived = hostWaivedOverride ?? serverHostWaived;
  const totalCents = parseMoney(total || '0');

  const build = () => {
    if (totalCents === undefined) {
      setErrors({ total: t.form.invalidMoney });
      return undefined;
    }
    const parsed = SettlementInput.safeParse({
      courtCostCents: totalCents,
      shuttleCount: 0,
      shuttleUnitCostCents: 0,
      otherCostCents: 0,
      payers,
      includeLateCancels: includeLate,
    });
    if (!parsed.success) {
      setErrors(issuesToFieldErrors(parsed.error.issues));
      return undefined;
    }
    setErrors({});
    return parsed.data;
  };

  // Live preview with the shared calculator and the API's payer rule (the API recomputes authoritatively on finalise).
  const payerIds = selectPayers(roster, payers, includeLate).filter((uid) => !(hostWaived && uid === event.hostId));
  const preview = totalCents !== undefined ? computeSettlement({ courtCostCents: totalCents, shuttleCount: 0, shuttleUnitCostCents: 0, otherCostCents: 0, payerIds }) : undefined;

  const setHostShare = (pays: boolean) => {
    if (!hostRow) return;
    setHostWaivedOverride(!pays);
    hostUpdate.mutate({ userId: hostRow.userId, input: { paymentStatus: pays ? hostShareStatus(event, hostRow) : 'waived' } }, { onError: () => setHostWaivedOverride(undefined) });
  };

  const run = () => {
    const data = build();
    if (!data) return;
    if (!window.confirm(t.settle.finalizeConfirm)) return;
    finalize.mutate(data, { onSuccess: () => toast(t.common.done) });
  };

  return (
    <div className="stack">
      <h1>
        {t.settle.title} · <Link to={`/e/${event.eventId}`}>{event.title}</Link>
      </h1>
      <p className="muted small">{t.settle.intro}</p>
      {preview ? (
        <Card>
          <h2>{t.settle.preview}</h2>
          <div className="list">
            <div className="item">
              <span className="grow">{t.settle.total}</span>
              <strong className="num">{formatCents(preview.totalCents, currency, locale)}</strong>
            </div>
            <div className="item">
              <span className="grow">{t.settle.payerCount}</span>
              <strong className="num">{preview.payerCount}</strong>
            </div>
            <div className="item">
              <span className="grow">{t.settle.perPlayer}</span>
              <strong className="num">{formatCents(preview.perPlayerCents, currency, locale)}</strong>
            </div>
            {preview.surplusCents !== 0 ? (
              <div className="item">
                <span className="grow">{t.settle.surplus}</span>
                <span className="num">{formatCents(preview.surplusCents, currency, locale)}</span>
              </div>
            ) : null}
          </div>
        </Card>
      ) : null}
      {!started ? <Banner>{t.settle.notStarted}</Banner> : null}
      {settlement ? (
        <Banner tone="ok">
          {t.settle.finalizedAt(formatDateTime(settlement.finalizedAt, event.timezone, locale))} · {t.settle.refinalize}{' '}
          <Link to={`/e/${event.eventId}#payments`}>{t.settle.goToRoster}</Link>
        </Banner>
      ) : null}
      {finalize.error ? <Banner tone="error">{errorMessage(finalize.error)}</Banner> : null}
      {hostUpdate.error ? <Banner tone="error">{errorMessage(hostUpdate.error)}</Banner> : null}
      {finalize.data && finalize.data.warnings.length > 0 ? (
        <Banner>
          <strong>{t.settle.warnings}</strong>
          <ul>
            {finalize.data.warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </Banner>
      ) : null}
      <Card>
        <Field label={t.settle.totalInput} hint={t.settle.totalHint} error={errors.total ?? errors.courtCostCents}>
          <input className="input" inputMode="decimal" placeholder="96.00" value={total} autoFocus onChange={(e) => setTotal(e.target.value)} />
        </Field>
        <Segmented
          label={t.settle.payers}
          value={payers}
          onChange={setPayers}
          options={[
            { value: 'attended', label: t.settle.payersAttended },
            { value: 'confirmed', label: t.settle.payersConfirmed },
          ]}
        />
        {hostRow ? <Check label={t.settle.hostShare} checked={!hostWaived} onChange={setHostShare} /> : null}
        {lateCancels.length > 0 ? (
          <Field label={t.settle.includeLateCancels}>
            {lateCancels.map((s) => (
              <Check
                key={s.userId}
                label={s.displayName}
                checked={includeLate.includes(s.userId)}
                onChange={(v) => setIncludeLate(v ? [...includeLate, s.userId] : includeLate.filter((u) => u !== s.userId))}
              />
            ))}
          </Field>
        ) : null}
      </Card>
      <StickyBar
        title={preview && totalCents ? `${t.settle.perPlayer} ${formatCents(preview.perPlayerCents, currency, locale)}` : t.settle.preview}
        helper={preview && totalCents ? `${t.settle.total} ${formatCents(preview.totalCents, currency, locale)} · ${t.settle.payerCount} ${preview.payerCount}` : undefined}>
        <Button large loading={finalize.isPending} disabled={!started || !preview || preview.payerCount === 0 || !totalCents} onClick={run}>
          {t.settle.finalize}
        </Button>
      </StickyBar>
    </div>
  );
}
