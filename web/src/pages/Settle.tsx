import { SettlementInput, computeSettlement, selectPayers, type Signup, type SignupPublic } from '@badmintonsmash/shared';
import { useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';

import { useEvent, useFinalize, useHostUpdateSignup, useSettlement } from '@/api/hooks';
import { useConfirm } from '@/components/ConfirmDialog';
import { hostShareStatus } from '@/components/PaymentCard';
import { StickyBar } from '@/components/StickyBar';
import { useToast } from '@/components/Toast';
import { Banner, Button, Card, Check, Field, Segmented, Spinner } from '@/components/ui';
import { useLocale, useT } from '@/i18n';
import { errorMessage, issuesToFieldErrors } from '@/lib/errors';
import { centsToInput, formatCents, formatDateTime, parseMoney } from '@/lib/format';
import { useDocumentTitle } from '@/lib/title';

function isFull(s: Signup | SignupPublic): s is Signup {
  return 'partySize' in s;
}

type Mode = 'perPerson' | 'total';

/**
 * Settlement, kept simple: the host types what each player pays (default) or a total to split evenly.
 * Per-person goes to the API as perPlayerOverrideCents with zero cost fields (the API records
 * total = N × share, surplus 0); total mode is the plain even split with courtCostCents = total. The host pays a share like any attendee unless they waive their own row.
 */
export function SettlePage() {
  const t = useT();
  const locale = useLocale();
  const toast = useToast();
  const confirm = useConfirm();
  const { id = '' } = useParams();
  const q = useEvent(id);
  useDocumentTitle(q.data?.kind === 'detail' ? q.data.detail.event.title : undefined);
  const isHost = q.data?.kind === 'detail' && q.data.detail.me.isHost;
  const existing = useSettlement(id, isHost);
  const finalize = useFinalize(id);
  const hostUpdate = useHostUpdateSignup(id);
  const [mode, setMode] = useState<Mode>('perPerson');
  const [amount, setAmount] = useState(''); // per-person or total, depending on mode
  const [payers, setPayers] = useState<'attended' | 'confirmed'>('attended');
  const [includeLate, setIncludeLate] = useState<string[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [seeded, setSeeded] = useState(false);

  const settlement = existing.data ?? undefined;
  const detail = q.data?.kind === 'detail' ? q.data.detail : undefined;
  // A fixed-fee session was priced per player when it was created: start from that amount.
  const fixedCents = detail?.event.fee.mode === 'fixed' ? detail.event.fee.fixedAmountCents : undefined;
  if (!seeded && detail && !(isHost && existing.isPending)) {
    setSeeded(true);
    if (settlement) {
      if (settlement.perPlayerOverrideCents !== undefined) {
        setMode('perPerson');
        setAmount(centsToInput(settlement.perPlayerOverrideCents));
      } else {
        setMode('total');
        setAmount(centsToInput(settlement.totalCents));
      }
      setPayers(settlement.payers);
      setIncludeLate(settlement.includeLateCancels);
    } else if (fixedCents !== undefined) {
      setMode('perPerson');
      setAmount(centsToInput(fixedCents));
    }
  }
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
  const money = (cents: number) => formatCents(cents, currency, locale);
  const started = Date.parse(event.startsAt) <= Date.now();
  const lateCancels = roster.filter((s) => s.status === 'cancelled' && s.lateCancel);
  const hostRow = roster.find((s) => s.userId === event.hostId && s.status === 'confirmed');
  const serverHostWaived = hostRow?.paymentStatus === 'waived';
  const hostWaived = hostWaivedOverride ?? serverHostWaived;

  // Same payer rule as the API: confirmed (or attended) players plus the late cancels the host includes, minus a waived host.
  const payerIds = selectPayers(roster, payers, includeLate).filter((uid) => !(hostWaived && uid === event.hostId));
  const n = new Set(payerIds).size;
  const cents = parseMoney(amount || '0');
  const costCents = cents === undefined ? undefined : mode === 'perPerson' ? 0 : cents;
  const computed =
    cents !== undefined && costCents !== undefined
      ? computeSettlement({ courtCostCents: costCents, shuttleCount: 0, shuttleUnitCostCents: 0, otherCostCents: 0, payerIds, perPlayerOverrideCents: mode === 'perPerson' ? cents : undefined })
      : undefined;
  // Shown figures: per-person mode is N × share by definition; total mode comes from the shared calculator.
  const preview = computed && cents !== undefined ? (mode === 'perPerson' ? { ...computed, totalCents: cents * n, perPlayerCents: cents, surplusCents: 0 } : computed) : undefined;
  const valid = cents !== undefined && cents > 0 && n > 0;

  const build = () => {
    if (cents === undefined || costCents === undefined) {
      setErrors({ amount: t.form.invalidMoney });
      return undefined;
    }
    const parsed = SettlementInput.safeParse({
      courtCostCents: costCents,
      shuttleCount: 0,
      shuttleUnitCostCents: 0,
      otherCostCents: 0,
      payers,
      includeLateCancels: includeLate,
      ...(mode === 'perPerson' ? { perPlayerOverrideCents: cents } : {}),
    });
    if (!parsed.success) {
      setErrors(issuesToFieldErrors(parsed.error.issues));
      return undefined;
    }
    setErrors({});
    return parsed.data;
  };

  // Switching keeps the number meaningful: per-person × N becomes the total, a total becomes the even share.
  const switchMode = () => {
    const next: Mode = mode === 'perPerson' ? 'total' : 'perPerson';
    if (cents !== undefined && cents > 0 && n > 0) setAmount(centsToInput(next === 'total' ? cents * n : Math.ceil(cents / n)));
    setErrors({});
    setMode(next);
  };

  const setHostShare = (pays: boolean) => {
    if (!hostRow) return;
    setHostWaivedOverride(!pays);
    hostUpdate.mutate({ userId: hostRow.userId, input: { paymentStatus: pays ? hostShareStatus(event, hostRow) : 'waived' } }, { onError: () => setHostWaivedOverride(undefined) });
  };

  const run = async () => {
    const data = build();
    if (!data) return;
    const r = await confirm({ title: t.settle.finalize, body: t.settle.finalizeConfirm, confirmLabel: t.common.confirm });
    if (!r.ok) return;
    finalize.mutate(data, { onSuccess: () => toast(t.common.done) });
  };

  const liveLine = preview
    ? mode === 'perPerson'
      ? t.settle.perPersonLine(n, money(preview.totalCents))
      : `${t.settle.perPlayer} ${money(preview.perPlayerCents)}`
    : '';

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
              <strong className="num">{money(preview.totalCents)}</strong>
            </div>
            <div className="item">
              <span className="grow">{t.settle.payerCount}</span>
              <strong className="num">{preview.payerCount}</strong>
            </div>
            <div className="item">
              <span className="grow">{t.settle.perPlayer}</span>
              <strong className="num">{money(preview.perPlayerCents)}</strong>
            </div>
            {mode === 'total' && preview.surplusCents !== 0 ? (
              <div className="item">
                <span className="grow">{t.settle.surplus}</span>
                <span className="num">{money(preview.surplusCents)}</span>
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
        <Field
          label={mode === 'perPerson' ? t.settle.perPerson : t.settle.totalInput}
          hint={mode === 'total' ? t.settle.totalHint : fixedCents !== undefined && !settlement ? t.settle.fixedCaption : undefined}
          error={errors.amount ?? errors.perPlayerOverrideCents ?? errors.courtCostCents}>
          <input className="input" inputMode="decimal" placeholder={mode === 'perPerson' ? '20.00' : '96.00'} value={amount} autoFocus onChange={(e) => setAmount(e.target.value)} />
        </Field>
        <div className="row between">
          <span className="small muted num">{liveLine}</span>
          <button type="button" className="btn ghost sm" onClick={switchMode}>
            {mode === 'perPerson' ? t.settle.switchToTotal : t.settle.switchToPerPerson}
          </button>
        </div>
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
        title={preview && valid ? `${t.settle.perPlayer} ${money(preview.perPlayerCents)}` : t.settle.preview}
        helper={preview && valid ? (mode === 'perPerson' ? t.settle.perPersonLine(n, money(preview.totalCents)) : `${t.settle.total} ${money(preview.totalCents)} · ${t.settle.payerCount} ${preview.payerCount}`) : undefined}>
        <Button large loading={finalize.isPending} disabled={!started || !valid} onClick={() => void run()}>
          {t.settle.finalize}
        </Button>
      </StickyBar>
    </div>
  );
}
