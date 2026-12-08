import type { EventDetail, PaymentHandles as Handles } from '@badmintonsmash/shared';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';

import { useMe, useUpdateProfile } from '@/api/hooks';
import { PaymentHandles } from '@/components/PaymentHandles';
import { useToast } from '@/components/Toast';
import { Button, Card, Field } from '@/components/ui';
import { useT } from '@/i18n';
import { errorMessage } from '@/lib/errors';

function hasAny(h: Handles): boolean {
  return Object.values(h).some((v) => typeof v === 'string' && v.trim().length > 0);
}

/**
 * "How to pay the host" on a session page. Hosts without details get an inline setup form; players
 * see the host's handles once they exist or once fees are finalised, and nothing before that.
 */
export function HostPaymentCard({ detail }: { detail: EventDetail }) {
  const t = useT();
  const toast = useToast();
  const { host, me, event } = detail;
  const profile = useMe(me.isHost);
  const update = useUpdateProfile();
  const [etransfer, setEtransfer] = useState('');
  const [wechat, setWechat] = useState('');

  // The API only sends the host's handles to the host, to signed-up players and to anyone who still owes money.
  if (!me.isHost && host.paymentHandles === undefined) {
    const joinable = (event.status === 'open' || event.status === 'closed') && me.canJoin;
    return joinable ? (
      <Card>
        <div className="muted small">{t.event.payAfterJoin}</div>
      </Card>
    ) : null;
  }
  const handles: Handles = (me.isHost && profile.data ? profile.data.paymentHandles : host.paymentHandles) ?? {};

  if (me.isHost && profile.data && !hasAny(handles)) {
    const save = (e: FormEvent) => {
      e.preventDefault();
      const next: Handles = { ...profile.data!.paymentHandles };
      if (etransfer.trim()) next.etransfer = etransfer.trim();
      if (wechat.trim()) next.wechat = wechat.trim();
      update.mutate({ displayName: profile.data!.displayName, paymentHandles: next }, { onSuccess: () => toast(t.profile.saved) });
    };
    return (
      <form className="card" onSubmit={save}>
        <h2>{t.event.payHostSetupTitle}</h2>
        <div className="muted small">{t.event.payHostSetupHint}</div>
        {update.error ? <div className="banner error">{errorMessage(update.error)}</div> : null}
        <Field label={t.profile.etransfer}>
          <input className="input" type="email" inputMode="email" autoCapitalize="none" value={etransfer} maxLength={120} onChange={(e) => setEtransfer(e.target.value)} />
        </Field>
        <Field label={t.profile.wechat} optional={t.common.optional}>
          <input className="input" value={wechat} maxLength={120} onChange={(e) => setWechat(e.target.value)} />
        </Field>
        <div className="row">
          <Button type="submit" small loading={update.isPending} disabled={!etransfer.trim() && !wechat.trim()}>
            {t.common.save}
          </Button>
          <Link to="/profile" className="btn ghost sm">
            {t.event.editPayment}
          </Link>
        </div>
      </form>
    );
  }

  // Players: nothing to show until the host has payment details or fees are settled.
  if (!me.isHost && !hasAny(handles) && !event.settlement) return null;

  return (
    <Card>
      <h2>{t.event.howToPay}</h2>
      <div className="muted small">{host.displayName}</div>
      {hasAny(handles) ? <PaymentHandles handles={handles} /> : <div className="muted small">{t.event.payHostNone}</div>}
      {me.isHost ? (
        <Link to="/profile" className="btn ghost sm" style={{ alignSelf: 'flex-start' }}>
          {t.event.editPayment}
        </Link>
      ) : null}
    </Card>
  );
}
