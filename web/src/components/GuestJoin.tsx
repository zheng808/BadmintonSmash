import type { EventPublic } from '@badmintonsmash/shared';
import { Link } from 'react-router-dom';

import { useGuestJoin, type GuestJoinState } from '@/auth/useGuestJoin';
import { Banner, Button, Field } from '@/components/ui';
import { useT } from '@/i18n';

/**
 * The public event page's call to action (ACC-12). With `showForm`, the card carries the nickname
 * input itself; otherwise the input lives in the sticky bar and the card keeps the hint, errors and
 * the sign-in link.
 */
export function GuestJoinCard({ g, showForm }: { g: GuestJoinState; showForm: boolean }) {
  const t = useT();
  if (!g.canJoin) {
    return (
      <div className="card">
        <Banner>{g.cannotJoinReason}</Banner>
        <Link to={g.signInHref} className="btn ghost sm">
          {t.guest.haveAccount}
        </Link>
      </div>
    );
  }
  return (
    <form className="card" onSubmit={(e) => void g.submit(e)}>
      {g.error ? <Banner tone="error">{g.error}</Banner> : null}
      {showForm ? (
        <>
          <Field label={t.guest.title} hint={t.guest.hint}>
            <input className="input" value={g.name} maxLength={40} autoComplete="nickname" placeholder={t.guest.placeholder} onChange={(e) => g.setName(e.target.value)} disabled={g.busy} />
          </Field>
          <Button type="submit" block loading={g.busy} disabled={g.name.trim().length < 2}>
            {g.wouldWaitlist ? t.event.joinWaitlist : t.event.join}
          </Button>
        </>
      ) : (
        <div>
          <div className="strong">{t.guest.title}</div>
          <div className="muted small">{t.guest.hint}</div>
        </div>
      )}
      <Link to={g.signInHref} className="btn ghost sm">
        {t.guest.haveAccount}
      </Link>
    </form>
  );
}

/** Sticky bottom bar with the nickname box and the join button, for signed-out visitors. */
export function GuestJoinBar({ g }: { g: GuestJoinState }) {
  const t = useT();
  if (!g.canJoin) return null;
  return (
    <form
      className="sticky-bar"
      onSubmit={(e) => void g.submit(e)}
      aria-label={t.guest.title}>
      <input className="input grow" value={g.name} maxLength={40} autoComplete="nickname" placeholder={t.guest.placeholder} onChange={(e) => g.setName(e.target.value)} disabled={g.busy} />
      <Button type="submit" large loading={g.busy} disabled={g.name.trim().length < 2} style={{ minWidth: 112 }}>
        {g.wouldWaitlist ? t.event.joinWaitlist : t.event.join}
      </Button>
    </form>
  );
}

/** Backwards-compatible all-in-one card (card with its own form, no sticky bar). */
export function GuestJoin({ event }: { event: EventPublic }) {
  const g = useGuestJoin(event);
  return <GuestJoinCard g={g} showForm />;
}
