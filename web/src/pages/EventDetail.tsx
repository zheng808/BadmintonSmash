import type { EventDetail, EventPublic, Signup, SignupPublic } from '@badmintonsmash/shared';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';

import { useEvent, useEventAction, useJoin, useLeave, useUpdateMySignup, type EventAction } from '@/api/hooks';
import { useSession } from '@/auth/session';
import { Avatar } from '@/components/Avatar';
import { useGuestJoin } from '@/auth/useGuestJoin';
import { StatusChip } from '@/components/EventCard';
import { GuestJoinBar, GuestJoinCard } from '@/components/GuestJoin';
import { IconCalendar, IconPin, IconShuttle } from '@/components/Icons';
import { LevelChip } from '@/components/LevelChip';
import { HostPaymentCard } from '@/components/HostPaymentCard';
import { PayPill, PaymentCard, collectsPayments, expectedCents, payState } from '@/components/PaymentCard';
import { StickyBar } from '@/components/StickyBar';
import { useToast } from '@/components/Toast';
import { mapsLink } from '@/components/VenuePicker';
import { Banner, Button, Card, Chip, Field, Meter, SkeletonHero } from '@/components/ui';
import { env, eventShareUrl } from '@/env';
import { useLocale, useT } from '@/i18n';
import { errorMessage } from '@/lib/errors';
import { formatCents, formatDateTime, formatRange } from '@/lib/format';
import { copyText, rosterText, splitRoster } from '@/lib/roster';

function isHostView(s: Signup | SignupPublic): s is Signup {
  return 'partySize' in s;
}

function Header({ event }: { event: EventPublic }) {
  const t = useT();
  const locale = useLocale();
  const link = mapsLink(event.venue);
  const left = event.capacity - event.confirmedCount;
  const fee =
    event.fee.mode === 'fixed' && event.fee.fixedAmountCents !== undefined
      ? t.event.feeFixed(formatCents(event.fee.fixedAmountCents, event.fee.currency, locale))
      : `${t.event.feeSettleAfter}${event.fee.estimateCents !== undefined ? ` · ${t.event.feeEstimate(formatCents(event.fee.estimateCents, event.fee.currency, locale))}` : ''}`;
  return (
    <Card className="hero">
      <div className="row">
        <LevelChip level={event.level} />
        <StatusChip status={event.status} />
      </div>
      <h1 className="t-display">{event.title}</h1>
      <div className="icon-row">
        <IconCalendar />
        <div>{formatRange(event.startsAt, event.endsAt, event.timezone, locale)}</div>
      </div>
      <div className="icon-row">
        <IconPin />
        <div>
          <div>
            {event.venue.name}
            {link ? (
              <>
                {' '}
                <a href={link} target="_blank" rel="noreferrer" className="small">
                  {t.event.openMap} ↗
                </a>
              </>
            ) : null}
          </div>
          {event.venue.address ? <div className="muted small">{event.venue.address}</div> : null}
        </div>
      </div>
      <div className="icon-row">
        <Avatar id={event.hostId} name={event.hostDisplayName} />
        <div style={{ paddingTop: 5 }}>{t.event.hostedBy(event.hostDisplayName)}</div>
      </div>
      <Meter value={event.confirmedCount} max={event.capacity} />
      <div className="row small">
        <span className="num">{t.event.confirmedOf(event.confirmedCount, event.capacity)}</span>
        {event.status === 'open' ? <span className="muted">· {left > 0 ? t.event.spotsLeft(left) : t.event.full}</span> : null}
        {event.waitlistCount > 0 ? <span className="muted">· {t.event.waitlistCount(event.waitlistCount)}</span> : null}
        {event.courts ? <span className="muted">· {t.event.courts(event.courts)}</span> : null}
      </div>
      <div className="small">{fee}</div>
      {event.shuttleBrand ? (
        <div className="icon-row small">
          <IconShuttle />
          <div>
            {t.event.shuttleBrand} · {event.shuttleBrand}
          </div>
        </div>
      ) : null}
      {event.signupClosesAt && event.status === 'open' ? <div className="muted small">{t.event.signupsClose(formatDateTime(event.signupClosesAt, event.timezone, locale))}</div> : null}
      {event.cancelDeadlineHours ? <div className="muted small">{t.event.cancelDeadline(event.cancelDeadlineHours)}</div> : null}
      {event.description ? <p className="pre">{event.description}</p> : null}
    </Card>
  );
}

const ROSTER_PREVIEW = 8;

function RosterRow({ s, index }: { s: Signup | SignupPublic; index: number }) {
  return (
    <div className="item">
      <span className="seq">{index}</span>
      <Avatar id={s.userId} name={s.displayName} />
      <span className="grow">
        <span className="name">{s.displayName}</span>
        {(s as { paymentStatus?: string }).paymentStatus === 'paid' ? ' ✅ ' : ' '}
        <LevelChip level={s.skillLevel} />
        {isHostView(s) && payState(s) === 'claimed' ? (
          <>
            {' '}
            <PayPill state="claimed" />
          </>
        ) : null}
        {isHostView(s) && s.note ? <div className="caption muted">{s.note}</div> : null}
      </span>
    </div>
  );
}

function Roster({ roster, capacity }: { roster: (Signup | SignupPublic)[]; capacity: number }) {
  const t = useT();
  const [expanded, setExpanded] = useState(false);
  const { confirmed, waitlisted } = splitRoster(roster);
  const shown = expanded ? confirmed : confirmed.slice(0, ROSTER_PREVIEW);
  const hidden = confirmed.length - shown.length;
  return (
    <Card>
      <div className="row between">
        <h2>
          {t.event.roster} <span className="muted small num">{t.event.confirmedOf(confirmed.length, capacity)}</span>
        </h2>
        {confirmed.length > 0 ? (
          <span className="avatar-row" aria-hidden>
            {confirmed.slice(0, 5).map((s) => (
              <Avatar key={s.userId} id={s.userId} name={s.displayName} />
            ))}
          </span>
        ) : null}
      </div>
      {confirmed.length === 0 ? <div className="muted small">{t.roster.empty}</div> : null}
      <div className="list">
        {shown.map((s, i) => (
          <RosterRow key={s.userId} s={s} index={i + 1} />
        ))}
      </div>
      {hidden > 0 ? (
        <Button variant="ghost" small onClick={() => setExpanded(true)}>
          {t.event.showAll(confirmed.length)}
        </Button>
      ) : expanded && confirmed.length > ROSTER_PREVIEW ? (
        <Button variant="ghost" small onClick={() => setExpanded(false)}>
          {t.event.showLess}
        </Button>
      ) : null}
      {waitlisted.length > 0 ? (
        <>
          <h3>{t.event.waitlist}</h3>
          <div className="list">
            {waitlisted.map((s, i) => (
              <RosterRow key={s.userId} s={s} index={i + 1} />
            ))}
          </div>
        </>
      ) : null}
    </Card>
  );
}

/** Leave = cancel the sign-up, always behind the same confirm (with the late-cancel warning when it applies). */
function useCancelSignup(detail: EventDetail) {
  const t = useT();
  const { event } = detail;
  const leave = useLeave(event.eventId);
  const canCancel = event.status === 'open' || event.status === 'closed';
  const late = event.cancelDeadlineHours !== undefined && Date.now() > Date.parse(event.startsAt) - event.cancelDeadlineHours * 3_600_000;
  const cancel = () => {
    const text = late && event.cancelDeadlineHours !== undefined ? `${t.event.leaveConfirm}\n\n${t.event.leaveLate(event.cancelDeadlineHours)}` : t.event.leaveConfirm;
    if (window.confirm(text)) leave.mutate();
  };
  return { cancel, pending: leave.isPending, error: leave.error, canCancel };
}

/** "My sign-up" card right under the hero: status, money, note and a full-width cancel button. Joining lives in the sticky bar. */
function PlayerActions({ detail }: { detail: EventDetail }) {
  const t = useT();
  const locale = useLocale();
  const { event, me } = detail;
  const updateMine = useUpdateMySignup(event.eventId);
  const leave = useCancelSignup(detail);
  const [note, setNote] = useState(me.signup?.note ?? '');
  const active = me.signup && (me.signup.status === 'confirmed' || me.signup.status === 'waitlisted');
  const err = updateMine.error ?? leave.error;
  const owed = me.signup?.amountOwedCents;
  const collecting = collectsPayments(event);
  const cents = me.signup ? expectedCents(event, me.signup) : undefined;
  if (!active && me.canJoin) return null;
  return (
    <Card>
      {active && me.signup ? (
        <div className="row between">
          <h2>{t.event.mySignup}</h2>
          <Chip tone={me.signup.status === 'confirmed' ? 'ok' : 'warn'}>{me.signup.status === 'confirmed' ? t.signup.confirmed : t.event.youAreWaitlisted(me.position ?? 1)}</Chip>
        </div>
      ) : null}
      {err ? <Banner tone="error">{errorMessage(err)}</Banner> : null}
      {active && me.signup ? (
        <>
          {collecting && cents !== undefined ? (
            <div className="row between">
              <span className="title">{owed !== undefined ? t.event.owe(formatCents(owed, event.fee.currency, locale)) : t.event.feeEstimate(formatCents(cents, event.fee.currency, locale))}</span>
              <PayPill state={payState(me.signup)} />
            </div>
          ) : null}
          {collecting && me.signup.status === 'confirmed' && payState(me.signup) === 'unpaid' ? (
            <Button variant="secondary" small loading={updateMine.isPending} onClick={() => updateMine.mutate({ claimedPaid: true })}>
              {t.event.iHavePaid} ✅
            </Button>
          ) : null}
          {collecting && payState(me.signup) === 'claimed' ? <span className="muted small">{t.pay.claimedDone}</span> : null}
          <Field label={t.event.note} optional={t.common.optional}>
            <div className="row">
              <input className="input grow" value={note} maxLength={200} placeholder={t.event.noteHint} onChange={(e) => setNote(e.target.value)} />
              <Button variant="secondary" small loading={updateMine.isPending} disabled={note === (me.signup.note ?? '')} onClick={() => updateMine.mutate({ note: note.trim() })}>
                {t.event.saveNote}
              </Button>
            </div>
          </Field>
          {leave.canCancel ? (
            <>
              <Button variant="danger" block loading={leave.pending} onClick={leave.cancel}>
                {t.event.leave}
              </Button>
              <div className="caption muted">{t.event.leaveHint}</div>
            </>
          ) : null}
        </>
      ) : (
        <Banner>{me.cannotJoinReason ?? t.event.cannotJoin}</Banner>
      )}
    </Card>
  );
}

/** Signed-out visitor: hint card after the hero, copy-link row, and the nickname join box pinned to the bottom. */
function PublicJoin({ event, copyLink }: { event: EventPublic; copyLink: () => void }) {
  const t = useT();
  const g = useGuestJoin(event);
  return (
    <>
      <GuestJoinCard g={g} showForm={false} />
      <div className="row">
        <Button variant="tonal" small onClick={copyLink}>
          {t.event.shareLink}
        </Button>
      </div>
      <GuestJoinBar g={g} />
    </>
  );
}

/** The one primary action for this visitor, pinned to the bottom of the screen. */
function ActionBar({ detail }: { detail: EventDetail }) {
  const t = useT();
  const toast = useToast();
  const { event, me, roster } = detail;
  const join = useJoin(event.eventId);
  const cancelSignup = useCancelSignup(detail);
  const left = event.capacity - event.confirmedCount;
  const counts = `${t.event.confirmedOf(event.confirmedCount, event.capacity)}${event.waitlistCount > 0 ? ` · ${t.event.waitlistCount(event.waitlistCount)}` : ''}`;
  const err = join.error;
  const shareUrl = eventShareUrl(event.eventId);
  const canNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';
  const share = async () => {
    const text = rosterText(event, roster, shareUrl);
    if (canNativeShare) {
      try {
        await navigator.share({ title: event.title, text, url: shareUrl });
        return;
      } catch {
        // cancelled or unsupported payload: fall back to the clipboard
      }
    }
    if (await copyText(text)) toast(t.common.copied);
  };

  if (me.isHost) {
    const editable = event.status !== 'cancelled' && event.status !== 'completed';
    const settleable = event.status !== 'draft' && event.status !== 'cancelled' && Date.parse(event.startsAt) <= Date.now();
    if (!editable && !settleable) return null;
    return (
      <StickyBar title={t.event.hostTools} helper={counts}>
        {settleable ? (
          <Link to={`/e/${event.eventId}/settle`} className="btn lg">
            {t.event.actions.settle}
          </Link>
        ) : (
          <Link to={`/e/${event.eventId}/edit`} className="btn lg">
            {t.event.actions.edit}
          </Link>
        )}
      </StickyBar>
    );
  }

  const active = me.signup && (me.signup.status === 'confirmed' || me.signup.status === 'waitlisted');
  if (active && me.signup) {
    return (
      <StickyBar title={me.signup.status === 'confirmed' ? t.event.youAreIn : t.event.youAreWaitlisted(me.position ?? 1)} helper={cancelSignup.error ? errorMessage(cancelSignup.error) : counts}>
        {cancelSignup.canCancel ? (
          <Button variant="ghost" className="danger-text compact" loading={cancelSignup.pending} onClick={cancelSignup.cancel}>
            {t.event.leave}
          </Button>
        ) : null}
        <Button variant="tonal" className="compact" onClick={() => void share()}>
          {canNativeShare ? t.event.shareAction : t.event.shareRoster}
        </Button>
      </StickyBar>
    );
  }
  if (!me.canJoin) return null;
  const full = left <= 0;
  return (
    <StickyBar title={full ? t.event.full : t.event.spotsLeft(left)} helper={err ? errorMessage(err) : counts}>
      <Button large loading={join.isPending} onClick={() => join.mutate({})}>
        {full ? t.event.joinWaitlist : t.event.join}
      </Button>
    </StickyBar>
  );
}

function HostTools({ detail }: { detail: EventDetail }) {
  const t = useT();
  const { event } = detail;
  const act = useEventAction(event.eventId);
  const run = (action: EventAction, confirmText?: string) => {
    if (confirmText && !window.confirm(confirmText)) return;
    const body = action === 'cancel' ? { reason: window.prompt(t.event.cancelReason) ?? undefined } : undefined;
    act.mutate({ action, body });
  };
  const s = event.status;
  return (
    <Card>
      <h2>{t.event.hostTools}</h2>
      {act.error ? <Banner tone="error">{errorMessage(act.error)}</Banner> : null}
      <div className="row">
        {s !== 'cancelled' && s !== 'completed' ? (
          <Link to={`/e/${event.eventId}/edit`} className="btn secondary sm">
            {t.event.actions.edit}
          </Link>
        ) : null}
        <Link to={`/e/${event.eventId}/roster`} className="btn secondary sm">
          {t.event.actions.roster}
        </Link>
        <Link to={`/e/${event.eventId}/share`} className="btn secondary sm">
          {t.share.kit}
        </Link>
        {s !== 'draft' && s !== 'cancelled' ? (
          <Link to={`/e/${event.eventId}/settle`} className="btn secondary sm">
            {t.event.actions.settle}
          </Link>
        ) : null}
      </div>
      <div className="row">
        {s === 'draft' ? (
          <Button small loading={act.isPending} onClick={() => run('publish')}>
            {t.event.actions.publish}
          </Button>
        ) : null}
        {s === 'open' ? (
          <Button variant="secondary" small loading={act.isPending} onClick={() => run('close')}>
            {t.event.actions.close}
          </Button>
        ) : null}
        {s === 'closed' ? (
          <Button variant="secondary" small loading={act.isPending} onClick={() => run('reopen')}>
            {t.event.actions.reopen}
          </Button>
        ) : null}
        {s === 'open' || s === 'closed' ? (
          <Button variant="secondary" small loading={act.isPending} onClick={() => run('complete', t.event.completeConfirm)}>
            {t.event.actions.complete}
          </Button>
        ) : null}
        {s !== 'cancelled' && s !== 'completed' ? (
          <Button variant="danger" small loading={act.isPending} onClick={() => run('cancel', t.event.cancelConfirm)}>
            {t.event.actions.cancel}
          </Button>
        ) : null}
      </div>
    </Card>
  );
}

export function EventDetailPage() {
  const t = useT();
  const toast = useToast();
  const { id = '' } = useParams();
  const { session } = useSession();
  const q = useEvent(id);

  if (q.isPending) return <SkeletonHero />;
  if (q.error) return <Banner tone="error">{errorMessage(q.error)}</Banner>;
  const view = q.data;
  const event = view.kind === 'detail' ? view.detail.event : view.event;
  const shareUrl = eventShareUrl(event.eventId);
  const copyLink = () => void copyText(shareUrl).then((ok) => ok && toast(t.common.copied));
  const copyRoster = () => {
    if (view.kind !== 'detail') return;
    void copyText(rosterText(event, view.detail.roster, shareUrl)).then((ok) => ok && toast(t.common.copied));
  };

  return (
    <>
      {event.status === 'cancelled' ? <Banner tone="error">{t.event.cancelledBanner}</Banner> : null}
      {event.status === 'draft' ? <Banner>{t.event.draftBanner}</Banner> : null}
      <Header event={event} />
      {view.kind === 'detail' ? (
        <>
          {view.detail.me.isHost ? (
            <>
              <PaymentCard detail={view.detail} />
              <HostTools detail={view.detail} />
            </>
          ) : (
            <PlayerActions detail={view.detail} />
          )}
          <HostPaymentCard detail={view.detail} />
          <Roster roster={view.detail.roster} capacity={event.capacity} />
        </>
      ) : session.status !== 'signedIn' ? (
        // ACC-12: a visitor joins with just a nickname; the account is created behind the scenes.
        <PublicJoin event={event} copyLink={copyLink} />
      ) : (
        <Card>
          <p className="muted">{t.event.publicView}</p>
        </Card>
      )}
      {view.kind === 'detail' || session.status === 'signedIn' ? (
        <div className="row">
          <Button variant="tonal" small onClick={copyLink}>
            {t.event.shareLink}
          </Button>
          {view.kind === 'detail' ? (
            <Button variant="tonal" small onClick={copyRoster}>
              {t.event.shareRoster}
            </Button>
          ) : null}
          {env.devAuth ? <span className="muted small">dev</span> : null}
        </div>
      ) : null}
      {view.kind === 'detail' ? <ActionBar detail={view.detail} /> : null}
    </>
  );
}
