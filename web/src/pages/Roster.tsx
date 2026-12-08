import type { PaymentStatus, Signup, SignupPublic } from '@badmintonsmash/shared';
import { useState, type FormEvent } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';

import { useAddSignup, useEvent, useHostUpdateSignup, useRemoveSignup } from '@/api/hooks';
import { Avatar } from '@/components/Avatar';
import { useConfirm } from '@/components/ConfirmDialog';
import { LevelChip } from '@/components/LevelChip';
import { useToast } from '@/components/Toast';
import { Banner, Button, Card, Check, Chip, Segmented, Spinner } from '@/components/ui';
import { useLocale, useT } from '@/i18n';
import { errorMessage } from '@/lib/errors';
import { formatCents, formatDateTime } from '@/lib/format';
import { splitRoster } from '@/lib/roster';
import { useDocumentTitle } from '@/lib/title';

function isFull(s: Signup | SignupPublic): s is Signup {
  return 'partySize' in s;
}

export function RosterPage() {
  const t = useT();
  const locale = useLocale();
  const confirm = useConfirm();
  const { id = '' } = useParams();
  const q = useEvent(id);
  const hostUpdate = useHostUpdateSignup(id);
  const remove = useRemoveSignup(id);
  const add = useAddSignup(id);
  const [addMode, setAddMode] = useState<'name' | 'email'>('name');
  const [addValue, setAddValue] = useState('');
  const toast = useToast();
  const saved = { onSuccess: () => toast(t.common.saved) };
  useDocumentTitle(q.data?.kind === 'detail' ? q.data.detail.event.title : undefined);

  if (q.isPending) return <Spinner />;
  if (q.error) return <Banner tone="error">{errorMessage(q.error)}</Banner>;
  if (q.data.kind !== 'detail' || !q.data.detail.me.isHost) return <Navigate to={`/e/${id}`} replace />;
  const { event, roster } = q.data.detail;
  const full = roster.filter(isFull);
  const { confirmed, waitlisted } = splitRoster(full);
  // Hosts see leavers who left after the cancel deadline or who still owe a share; early cancels stay out of this list.
  const lateCancels = full.filter((s) => (s.status === 'cancelled' || s.status === 'removed') && (s.lateCancel || s.amountOwedCents !== undefined)).sort((a, b) => a.seq - b.seq);
  const settled = event.settlement !== undefined || event.fee.mode === 'fixed';
  const started = Date.parse(event.startsAt) <= Date.now();
  const collected = full.filter((s) => s.paymentStatus === 'paid' && s.userId !== event.hostId).reduce((a, s) => a + (s.amountOwedCents ?? 0), 0);
  const outstanding = full.filter((s) => s.paymentStatus === 'unpaid' && s.userId !== event.hostId).reduce((a, s) => a + (s.amountOwedCents ?? 0), 0);
  const err = hostUpdate.error ?? remove.error ?? add.error;

  const submitAdd = (e: FormEvent) => {
    e.preventDefault();
    const v = addValue.trim();
    if (!v) return;
    // Friends who only said "+1" in the group have no account: the host adds them by nickname.
    add.mutate(addMode === 'name' ? { displayName: v } : { email: v }, {
      onSuccess: () => {
        setAddValue('');
        toast(t.roster.added);
      },
    });
  };

  const row = (s: Signup, i: number, waitlist: boolean) => {
    const active = s.status === 'confirmed' || s.status === 'waitlisted';
    return (
    <div className="card" key={s.userId}>
      <div className="row between">
        <span className="title row nowrap">
          <span className="seq">{i + 1}</span> <Avatar id={s.userId} name={s.displayName} /> {s.displayName}
          {s.paymentStatus === 'paid' ? ' ✅' : ''} {s.addedByHost ? <Chip>{t.roster.addedByHost}</Chip> : null} <LevelChip level={s.skillLevel} />
        </span>
        <span className="row">
          {s.lateCancel ? <Chip tone="warn">{t.roster.lateCancel}</Chip> : null}
          {s.claimedPaidAt && s.paymentStatus === 'unpaid' ? <Chip tone="primary">{t.roster.claimed}</Chip> : null}
          {active ? (
            <Button
              variant="danger"
              small
              loading={remove.isPending && remove.variables?.userId === s.userId}
              onClick={() => {
                void confirm({ title: t.roster.remove, body: t.roster.removeConfirm(s.displayName), confirmLabel: t.roster.remove, cancelLabel: t.common.back, danger: true }).then((r) => {
                  if (r.ok) remove.mutate({ userId: s.userId });
                });
              }}>
              {t.roster.remove}
            </Button>
          ) : null}
        </span>
      </div>
      <div className="muted small">
        {t.roster.joined} {formatDateTime(s.joinedAt, event.timezone, locale)}
        {s.email ? ` · ${s.email}` : ''}
        {s.phone ? ` · ${s.phone}` : ''}
        {s.note ? ` · ${s.note}` : ''}
      </div>
      {!waitlist ? (
        <div className="row between">
          {started && s.status === 'confirmed' ? (
            <Check label={s.attended === false ? t.roster.noShow : t.roster.attended} checked={s.attended !== false} onChange={(v) => hostUpdate.mutate({ userId: s.userId, input: { attended: v } }, saved)} />
          ) : (
            <span />
          )}
          {settled && s.amountOwedCents !== undefined ? (
            <span className="row">
              <span className="small">
                {t.roster.amount} {formatCents(s.amountOwedCents, event.fee.currency, locale)}
              </span>
              <select
                className="input"
                style={{ minHeight: 36, width: 'auto', padding: '4px 8px' }}
                value={s.paymentStatus ?? 'unpaid'}
                onChange={(e) => hostUpdate.mutate({ userId: s.userId, input: { paymentStatus: e.target.value as PaymentStatus } }, saved)}>
                {(['unpaid', 'paid', 'waived'] as const).map((p) => (
                  <option key={p} value={p}>
                    {t.payment[p]}
                  </option>
                ))}
              </select>
            </span>
          ) : null}
        </div>
      ) : null}
    </div>
    );
  };

  return (
    <>
      <h1>
        <Link to={`/e/${event.eventId}`}>{event.title}</Link>
      </h1>
      <p className="muted small">{t.event.confirmedOf(event.confirmedCount, event.capacity)}{settled ? ` · ${t.roster.summary(formatCents(collected, event.fee.currency, locale), formatCents(outstanding, event.fee.currency, locale))}` : ''}</p>
      {err ? <Banner tone="error">{errorMessage(err)}</Banner> : null}
      <Card>
        <Segmented
          label={t.roster.add}
          value={addMode}
          onChange={(v) => {
            setAddMode(v);
            setAddValue('');
          }}
          options={[
            { value: 'name', label: t.roster.modeName },
            { value: 'email', label: t.roster.modeEmail },
          ]}
        />
        <form className="row" onSubmit={submitAdd}>
          <input
            className="input grow"
            type={addMode === 'email' ? 'email' : 'text'}
            maxLength={addMode === 'email' ? 120 : 40}
            placeholder={addMode === 'email' ? t.roster.addByEmail : t.roster.addByName}
            value={addValue}
            onChange={(e) => setAddValue(e.target.value)}
          />
          <Button type="submit" small loading={add.isPending} disabled={!addValue.trim()}>
            {t.roster.add}
          </Button>
        </form>
      </Card>
      <h2>{t.event.roster}</h2>
      {confirmed.length === 0 ? <p className="muted">{t.roster.empty}</p> : confirmed.map((s, i) => row(s, i, false))}
      {waitlisted.length > 0 ? (
        <>
          <h2>{t.event.waitlist}</h2>
          {waitlisted.map((s, i) => row(s, i, true))}
        </>
      ) : null}
      {lateCancels.length > 0 ? (
        <>
          <h2>{t.roster.lateCancels}</h2>
          <p className="muted small">{t.roster.lateCancelsHint}</p>
          {lateCancels.map((s, i) => row(s, i, false))}
        </>
      ) : null}
    </>
  );
}
