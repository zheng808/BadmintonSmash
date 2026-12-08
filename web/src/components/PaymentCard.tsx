import type { EventDetail, PaymentStatus, Signup, SignupPublic } from '@badmintonsmash/shared';

import { useHostUpdateSignup } from '@/api/hooks';
import { Avatar } from '@/components/Avatar';
import { Banner, Button, Card, Chip } from '@/components/ui';
import { useLocale, useT } from '@/i18n';
import { errorMessage } from '@/lib/errors';
import { formatCents } from '@/lib/format';

function isHostView(s: Signup | SignupPublic): s is Signup {
  return 'partySize' in s;
}

/** Fees are being collected when the price is known up front, an AA estimate exists, or the split is finalised. */
export function collectsPayments(event: EventDetail['event']): boolean {
  return event.fee.mode === 'fixed' || event.fee.estimateCents !== undefined || event.settlement !== undefined;
}

/** Per-player amount: recorded amount if the API set one, else the fixed price or the AA estimate. */
export function expectedCents(event: EventDetail['event'], s: Pick<Signup, 'amountOwedCents'>): number | undefined {
  return s.amountOwedCents ?? (event.fee.mode === 'fixed' ? event.fee.fixedAmountCents : event.fee.estimateCents);
}

/**
 * What the API gives the host's own row when they pay a share: settled on the spot for a fixed fee
 * (auto-paid at join) or once a finalised split recorded their share; otherwise unpaid. Used when un-waiving the host.
 */
export function hostShareStatus(event: EventDetail['event'], s: Pick<Signup, 'amountOwedCents'>): PaymentStatus {
  return event.fee.mode === 'fixed' || (event.settlement !== undefined && s.amountOwedCents !== undefined) ? 'paid' : 'unpaid';
}

export type PayState = 'paid' | 'claimed' | 'unpaid' | 'waived';

export function payState(s: Pick<Signup, 'paymentStatus' | 'claimedPaidAt'>): PayState {
  if (s.paymentStatus === 'paid') return 'paid';
  if (s.paymentStatus === 'waived') return 'waived';
  if (s.claimedPaidAt) return 'claimed';
  return 'unpaid';
}

const ORDER: Record<PayState, number> = { claimed: 0, unpaid: 1, paid: 2, waived: 3 };

export function PayPill({ state }: { state: PayState }) {
  const t = useT();
  if (state === 'claimed') return <Chip tone="primary">{t.pay.claimed}</Chip>;
  if (state === 'paid') return <Chip tone="ok">{t.payment.paid}</Chip>;
  if (state === 'waived') return <Chip>{t.payment.waived}</Chip>;
  return <Chip tone="warn">{t.payment.unpaid}</Chip>;
}

/** Host-only 收款 card: who paid, who says they paid, who has not; one tap to mark paid, undo, or waive. */
export function PaymentCard({ detail }: { detail: EventDetail }) {
  const t = useT();
  const locale = useLocale();
  const { event, roster, me } = detail;
  const update = useHostUpdateSignup(event.eventId);
  if (!me.isHost || !collectsPayments(event)) return null;
  const currency = event.fee.currency;
  const full = roster.filter(isHostView);
  const confirmed = full.filter((s) => s.status === 'confirmed');
  // Players who left but were charged a share (late cancels included at settlement) are collected from too.
  const charged = full.filter((s) => s.status !== 'confirmed' && s.status !== 'waitlisted' && s.amountOwedCents !== undefined);
  // The host's own share is in the split but never collected: it stays out of the counts and sums,
  // pinned under the list with just the "not paying a share" switch.
  const self = confirmed.find((s) => s.userId === event.hostId);
  const players = [...confirmed, ...charged].filter((s) => s.userId !== event.hostId).sort((a, b) => ORDER[payState(a)] - ORDER[payState(b)] || a.seq - b.seq);
  const counts = { paid: 0, claimed: 0, unpaid: 0, waived: 0 };
  let collected = 0;
  let outstanding = 0;
  let amountsKnown = true;
  for (const s of players) {
    const st = payState(s);
    counts[st] += 1;
    const cents = expectedCents(event, s);
    if (cents === undefined) amountsKnown = false;
    else if (st === 'paid') collected += cents;
    else if (st !== 'waived') outstanding += cents;
  }
  const set = (s: Signup, paymentStatus: PaymentStatus) => update.mutate({ userId: s.userId, input: { paymentStatus } });
  const estimateOnly = event.fee.mode === 'settle_after' && !event.settlement && event.fee.estimateCents !== undefined;
  const selfWaived = self?.paymentStatus === 'waived';
  const selfCents = self ? expectedCents(event, self) : undefined;
  const selfBusy = self !== undefined && update.isPending && update.variables?.userId === self.userId;

  return (
    <Card>
      <div id="payments" className="row between">
        <h2>{t.pay.title}</h2>
        <span className="caption muted num">{t.pay.summary(counts.paid, counts.claimed, counts.unpaid)}</span>
      </div>
      {amountsKnown && players.length > 0 ? <div className="small num">{t.roster.summary(formatCents(collected, currency, locale), formatCents(outstanding, currency, locale))}</div> : null}
      {estimateOnly && event.fee.estimateCents !== undefined ? <div className="caption muted">{t.pay.estimateNote(formatCents(event.fee.estimateCents, currency, locale))}</div> : null}
      {update.error ? <Banner tone="error">{errorMessage(update.error)}</Banner> : null}
      {players.length === 0 ? <div className="muted small">{t.pay.none}</div> : null}
      <div className="list">
        {players.map((s) => {
          const st = payState(s);
          const cents = expectedCents(event, s);
          const busy = update.isPending && update.variables?.userId === s.userId;
          return (
            <div className="item" key={s.userId} style={st === 'claimed' ? { background: 'var(--accent-soft)', margin: '0 -8px', padding: '8px', borderRadius: 'var(--r-sm)' } : undefined}>
              <Avatar id={s.userId} name={s.displayName} />
              <span className="grow">
                <span className="name">
                  {s.displayName}
                  {s.status !== 'confirmed' ? <span className="caption muted"> · {t.pay.leftLate}</span> : null}
                </span>
                <div className="caption muted num">
                  {st === 'paid' && event.settledPerPlayerCents !== undefined && s.amountOwedCents !== undefined && s.amountOwedCents !== event.settledPerPlayerCents
                    ? t.event.paidVsShare(formatCents(s.amountOwedCents, currency, locale), formatCents(event.settledPerPlayerCents, currency, locale))
                    : cents !== undefined
                      ? formatCents(cents, currency, locale)
                      : ''}
                </div>
              </span>
              <PayPill state={st} />
              {st === 'paid' ? (
                <Button variant="ghost" small loading={busy} onClick={() => set(s, 'unpaid')} aria-label={t.pay.unmark}>
                  {t.pay.unmark}
                </Button>
              ) : st === 'waived' ? (
                <Button variant="ghost" small loading={busy} onClick={() => set(s, 'unpaid')}>
                  {t.pay.unwaive}
                </Button>
              ) : (
                <>
                  <Button small loading={busy} onClick={() => set(s, 'paid')} aria-label={`${t.pay.markPaid} ${s.displayName}`}>
                    ✓
                  </Button>
                  <Button variant="ghost" small loading={busy} onClick={() => set(s, 'waived')}>
                    {t.pay.waive}
                  </Button>
                </>
              )}
            </div>
          );
        })}
        {self ? (
          <div className="item" data-self>
            <Avatar id={self.userId} name={self.displayName} />
            <span className="grow">
              <span className="name">
                {self.displayName}
                <span className="caption muted">{t.pay.self}</span>
              </span>
              <div className="caption muted num">{!selfWaived && selfCents !== undefined ? formatCents(selfCents, currency, locale) : ''}</div>
            </span>
            {selfWaived ? (
              <>
                <Chip>{t.payment.waived}</Chip>
                <Button variant="ghost" small loading={selfBusy} onClick={() => set(self, hostShareStatus(event, self))}>
                  {t.pay.unwaive}
                </Button>
              </>
            ) : (
              <>
                {self.paymentStatus === 'paid' ? <Chip tone="ok">{t.payment.paid}</Chip> : null}
                <Button variant="ghost" small loading={selfBusy} onClick={() => set(self, 'waived')}>
                  {t.pay.waive}
                </Button>
              </>
            )}
          </div>
        ) : null}
      </div>
      {self ? <div className="caption muted">{selfWaived ? t.pay.selfWaivedNote : t.pay.selfNote}</div> : null}
    </Card>
  );
}
