import { Link } from 'react-router-dom';

import { useMoney, useUpdateMySignup } from '@/api/hooks';
import { useSession } from '@/auth/session';
import { IconWallet } from '@/components/Icons';
import { PaymentHandles } from '@/components/PaymentHandles';
import { Banner, Button, Card, Chip, Empty, SkeletonCard } from '@/components/ui';
import { useLocale, useT } from '@/i18n';
import { errorMessage } from '@/lib/errors';
import { formatCents, formatDate } from '@/lib/format';
import { useDocumentTitle } from '@/lib/title';

function ClaimPaid({ eventId }: { eventId: string }) {
  const t = useT();
  const m = useUpdateMySignup(eventId);
  return (
    <Button variant="secondary" small loading={m.isPending} onClick={() => m.mutate({ claimedPaid: true })}>
      {t.event.iHavePaid}
    </Button>
  );
}

export function MoneyPage() {
  const t = useT();
  useDocumentTitle(t.nav.money);
  const locale = useLocale();
  const q = useMoney();
  const { session } = useSession();
  if (session.status === 'signedOut')
    return (
      <>
        <h1>{t.money.title}</h1>
        <Empty icon={<IconWallet />}>{t.money.signedOut}</Empty>
        <Link to="/sign-in?redirect=%2Fmoney" className="btn ghost sm" style={{ alignSelf: 'center' }}>
          {t.guest.haveAccount}
        </Link>
      </>
    );
  if (q.isPending)
    return (
      <>
        <h1>{t.money.title}</h1>
        <SkeletonCard />
      </>
    );
  if (q.error) return <Banner tone="error">{errorMessage(q.error)}</Banner>;
  const { owed, owedToMe } = q.data;
  if (owed.length === 0 && owedToMe.length === 0) {
    return (
      <>
        <h1>{t.money.title}</h1>
        <Empty icon={<IconWallet />}>{t.money.empty}</Empty>
      </>
    );
  }
  return (
    <>
      <h1>{t.money.title}</h1>
      {owed.length > 0 ? <h2>{t.money.owe}</h2> : null}
      {owed.map((o) => (
        <Card key={o.eventId}>
          <div className="row between">
            <Link to={`/e/${o.eventId}`} className="title">
              {o.title}
            </Link>
            <Chip tone={o.paymentStatus === 'paid' ? 'ok' : o.paymentStatus === 'waived' ? undefined : 'warn'}>{t.payment[o.paymentStatus]}</Chip>
          </div>
          <div className="muted small">{formatDate(o.startsAt, o.timezone, locale)}</div>
          <div className="row between">
            <span className="title num">
              {o.paymentStatus === 'paid' && o.settledPerPlayerCents !== undefined && o.settledPerPlayerCents !== o.amountOwedCents
                ? t.event.paidVsShare(formatCents(o.amountOwedCents, o.currency, locale), formatCents(o.settledPerPlayerCents, o.currency, locale))
                : formatCents(o.amountOwedCents, o.currency, locale)}
            </span>
            <span className="muted small">{t.money.payTo(o.hostDisplayName)}</span>
          </div>
          <PaymentHandles handles={o.paymentHandles} />
          {o.paymentStatus === 'unpaid' ? (o.claimedPaidAt ? <span className="muted small">{t.event.claimedPaid}</span> : <ClaimPaid eventId={o.eventId} />) : null}
        </Card>
      ))}
      {owedToMe.length > 0 ? <h2>{t.money.owedToMe}</h2> : null}
      {owedToMe.map((o) => (
        <Card key={o.eventId}>
          <div className="row between">
            <Link to={`/e/${o.eventId}/roster`} className="title">
              {o.title}
            </Link>
            <span className="muted small">{formatDate(o.startsAt, o.timezone, locale)}</span>
          </div>
          <div className="row small num">
            <span>
              {t.money.collected} {formatCents(o.collectedCents, o.currency, locale)}
            </span>
            <span>
              · {t.money.outstanding} {formatCents(o.outstandingCents, o.currency, locale)}
            </span>
            {o.waivedCents > 0 ? (
              <span>
                · {t.money.waived} {formatCents(o.waivedCents, o.currency, locale)}
              </span>
            ) : null}
          </div>
          <Link to={`/e/${o.eventId}#payments`} className="small">
            {t.pay.summary(o.paidCount, o.claimedCount, o.unpaidCount)}
          </Link>
        </Card>
      ))}
    </>
  );
}
