import type { CancelEventInput, EventDetail, EventPublic, Signup, SignupPublic } from '@badmintonsmash/shared';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';

import { useEvent, useEventAction, useJoin, useLeave, useUpdateMySignup, type EventAction } from '@/api/hooks';
import { useSession } from '@/auth/session';
import { Avatar } from '@/components/Avatar';
import { useConfirm } from '@/components/ConfirmDialog';
import { useGuestJoin } from '@/auth/useGuestJoin';
import { StatusChip, VisibilityChip } from '@/components/EventCard';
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
import { feeText } from '@/lib/fee';
import { formatCents, formatDateTime, formatRange } from '@/lib/format';
import { copyText, rosterText, splitRoster } from '@/lib/roster';
import { useDocumentTitle } from '@/lib/title';

function isHostView(s: Signup | SignupPublic): s is Signup {
  return 'partySize' in s;
}

function Header({ event, host }: { event: EventPublic; host?: boolean }) {
  const t = useT();
  const locale = useLocale();
  const link = mapsLink(event.venue);
  const left = event.capacity - event.confirmedCount;
  const fee = feeText(event, t, locale);
  return (
    <Card className="hero">
      <div className="row">
        <LevelChip level={event.level} />
        <StatusChip status={event.status} />
        {host ? <VisibilityChip visibility={event.visibility} /> : null}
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
  const t = useT();
  return (
    <div className="item">
      <span className="seq">{index}</span>
      <Avatar id={s.userId} name={s.displayName} />
      <span className="grow">
        <span className="name">{s.displayName}</span>
        {s.paymentStatus === 'paid' ? ' ✅ ' : ' '}
        {s.addedByHost ? <Chip>{t.roster.addedByHost}</Chip> : null}{' '}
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
  const confirm = useConfirm();
  const canCancel = event.status === 'open' || event.status === 'closed';
  const late = event.cancelDeadlineHours !== undefined && Date.now() > Date.parse(event.startsAt) - event.cancelDeadlineHours * 3_600_000;
  const cancel = async () => {
    const r = await confirm({ title: t.event.leave, body: late && event.cancelDeadlineHours !== undefined ? `${t.event.leaveConfirm} ${t.event.leaveLate(event.cancelDeadlineHours)}` : t.event.leaveConfirm, confirmLabel: t.event.confirmCancelSignup, cancelLabel: t.common.back, danger: true });
    if (r.ok) leave.mutate();
  };
  return { cancel, pending: leave.isPending, error: leave.error, canCancel };
}

/** "My sign-up" card right under the hero: status, money, note and a full-width cancel button. Joining lives in the sticky bar. */
function PlayerActions({ detail }: { detail: EventDetail }) {
  const t = useT();
  const locale = useLocale();
  const { event, me } = detail;
  const updateMine = useUpdateMySignup(event.eventId);
  const toast = useToast();
  const leave = useCancelSignup(detail);
  const [note, setNote] = useState(me.signup?.note ?? '');
  const active = me.signup && (me.signup.status === 'confirmed' || me.signup.status === 'waitlisted');
  const err = updateMine.error ?? leave.error;
  const owed = me.signup?.amountOwedCents;
  // A cancelled session asks nobody for money (the API drops unpaid shares; a paid row only matters to the host for refunds).
  const collecting = collectsPayments(event) && event.status !== 'cancelled';
  const cents = me.signup ? expectedCents(event, me.signup) : undefined;
  // Paid at the estimate stage and the final share differs: show both, nothing is reset.
  const share = event.settledPerPlayerCents;
  const prepaidMismatch = me.signup !== undefined && payState(me.signup) === 'paid' && owed !== undefined && share !== undefined && owed !== share;
  const refusal = (() => {
    const code = me.cannotJoinCode;
    if (code === 'removed' || me.signup?.status === 'removed') return t.event.removedByHost;
    if (code === 'signup_not_open_yet') return t.event.signupNotOpenYet;
    if (code === 'signup_window_closed') return t.event.signupWindowClosed;
    if (code === 'event_not_open') return t.event.cannotJoin;
    return t.event.cannotJoin;
  })();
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
              <span className="title">
                {prepaidMismatch && owed !== undefined && share !== undefined
                  ? t.event.paidVsShare(formatCents(owed, event.fee.currency, locale), formatCents(share, event.fee.currency, locale))
                  : owed !== undefined
                    ? t.event.owe(formatCents(owed, event.fee.currency, locale))
                    : t.event.feeEstimate(formatCents(cents, event.fee.currency, locale))}
              </span>
              <PayPill state={payState(me.signup)} />
            </div>
          ) : null}
          {collecting && me.signup.status === 'confirmed' && payState(me.signup) === 'unpaid' ? (
            <Button variant="secondary" small loading={updateMine.isPending} onClick={() => updateMine.mutate({ claimedPaid: true }, { onSuccess: () => toast(t.common.saved) })}>
              {t.event.iHavePaid} ✅
            </Button>
          ) : null}
          {collecting && payState(me.signup) === 'claimed' ? <span className="muted small">{t.pay.claimedDone}</span> : null}
          <Field label={t.event.note} optional={t.common.optional}>
            <div className="row">
              <input className="input grow" value={note} maxLength={200} placeholder={t.event.noteHint} onChange={(e) => setNote(e.target.value)} />
              <Button variant="secondary" small loading={updateMine.isPending} disabled={note === (me.signup.note ?? '')} onClick={() => updateMine.mutate({ note: note.trim() }, { onSuccess: () => toast(t.common.saved) })}>
                {t.event.saveNote}
              </Button>
            </div>
          </Field>
          {leave.canCancel ? (
            <>
              <Button variant="danger" block loading={leave.pending} onClick={() => void leave.cancel()}>
                {t.event.leave}
              </Button>
              <div className="caption muted">{t.event.leaveHint}</div>
            </>
          ) : null}
        </>
      ) : (
        <Banner>{refusal}</Banner>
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
        <div className="actions">
          {cancelSignup.canCancel ? (
            <Button variant="ghost" className="danger-text compact" loading={cancelSignup.pending} onClick={() => void cancelSignup.cancel()}>
              {t.event.leave}
            </Button>
          ) : null}
          <Button variant="tonal" className="compact" onClick={() => void share()}>
            {canNativeShare ? t.event.shareAction : t.event.shareRoster}
          </Button>
        </div>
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
  const { event, me } = detail;
  const act = useEventAction(event.eventId);
  const join = useJoin(event.eventId);
  const confirm = useConfirm();
  const toast = useToast();
  const navigate = useNavigate();
  // Every host action: in-app confirm where it matters, spinner while pending, toast on success, the API message on failure.
  const run = async (action: EventAction) => {
    let body: CancelEventInput | undefined;
    if (action === 'complete') {
      const r = await confirm({ title: t.event.actions.complete, body: t.event.completeConfirm, confirmLabel: t.event.actions.complete, cancelLabel: t.common.back });
      if (!r.ok) return;
    }
    if (action === 'cancel') {
      const r = await confirm({ title: t.event.actions.cancel, body: t.event.cancelConfirm, confirmLabel: t.event.confirmCancelSession, cancelLabel: t.common.back, danger: true, input: { label: t.event.cancelReason, maxLength: 200 } });
      if (!r.ok) return;
      body = r.value ? { reason: r.value } : {};
    }
    act.mutate(
      { action, body },
      {
        onSuccess: () => {
          if (action === 'cancel') {
            toast(t.event.cancelledToast);
            navigate('/', { replace: true });
          } else {
            toast(t.common.done);
          }
        },
      },
    );
  };
  const s = event.status;
  // A host who created the session without playing (or removed themselves) can still take a spot.
  const onRoster = me.signup?.status === 'confirmed' || me.signup?.status === 'waitlisted';
  const canJoinSelf = !onRoster && (s === 'open' || s === 'closed');
  return (
    <Card>
      <h2>{t.event.hostTools}</h2>
      {act.error ? <Banner tone="error">{errorMessage(act.error)}</Banner> : null}
      {join.error ? <Banner tone="error">{errorMessage(join.error)}</Banner> : null}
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
          <Button small loading={act.isPending} onClick={() => void run('publish')}>
            {t.event.actions.publish}
          </Button>
        ) : null}
        {canJoinSelf ? (
          <Button small loading={join.isPending} onClick={() => join.mutate({})}>
            {t.event.actions.joinSelf}
          </Button>
        ) : null}
        {s === 'open' ? (
          <Button variant="secondary" small loading={act.isPending} onClick={() => void run('close')}>
            {t.event.actions.close}
          </Button>
        ) : null}
        {s === 'closed' ? (
          <Button variant="secondary" small loading={act.isPending} onClick={() => void run('reopen')}>
            {t.event.actions.reopen}
          </Button>
        ) : null}
        {(s === 'open' || s === 'closed') && Date.parse(event.startsAt) <= Date.now() ? (
          <Button variant="secondary" small loading={act.isPending} onClick={() => void run('complete')}>
            {t.event.actions.complete}
          </Button>
        ) : null}
        {s !== 'cancelled' && s !== 'completed' ? (
          <Button variant="danger" small loading={act.isPending} onClick={() => void run('cancel')}>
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
  useDocumentTitle(q.data ? (q.data.kind === 'detail' ? q.data.detail.event.title : q.data.event.title) : undefined);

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
      <Header event={event} host={view.kind === 'detail' && view.detail.me.isHost} />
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
        // ACC-12: a visitor joins with just a nickname; the account is created behind the scenes. Nothing to join on a cancelled session.
        event.status === 'cancelled' ? null : <PublicJoin event={event} copyLink={copyLink} />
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
