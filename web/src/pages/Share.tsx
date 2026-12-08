import { isGuestProfile, spotsLeft } from '@badmintonsmash/shared';
import { Link, useNavigate, useParams } from 'react-router-dom';

import { useEvent, useMe } from '@/api/hooks';
import { useToast } from '@/components/Toast';
import { Banner, Button, Card, Spinner } from '@/components/ui';
import { env, eventShareUrl } from '@/env';
import { useLocale, useT } from '@/i18n';
import { errorMessage } from '@/lib/errors';
import { formatRange } from '@/lib/format';
import { feeText } from '@/lib/fee';
import { copyText, rosterText } from '@/lib/roster';
import { useDocumentTitle } from '@/lib/title';

/**
 * Host share kit: where a host lands right after creating a session, and reachable from the event
 * page later. The link, the 接龙 text ready for the WeChat group, and a nudge for guest hosts.
 */
export function SharePage() {
  const t = useT();
  const locale = useLocale();
  const toast = useToast();
  const navigate = useNavigate();
  const { id = '' } = useParams();
  const q = useEvent(id);
  const me = useMe();
  useDocumentTitle(q.data?.kind === 'detail' ? q.data.detail.event.title : undefined);

  if (q.isPending) return <Spinner />;
  if (q.error) return <Banner tone="error">{errorMessage(q.error)}</Banner>;
  const view = q.data;
  if (view.kind !== 'detail') return <Banner>{t.event.publicView}</Banner>;
  const { event, roster } = view.detail;
  const url = eventShareUrl(event.eventId);
  const text = rosterText(event, roster, url);
  const left = spotsLeft(event);

  const shareLink = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: event.title, url });
        return;
      } catch {
        // dismissed or unsupported payload; fall through to the clipboard
      }
    }
    if (await copyText(url)) toast(t.common.copied);
  };
  const copyRoster = () => void copyText(text).then((ok) => ok && toast(t.common.copied));

  return (
    <div className="stack">
      <div className="hero-intro">
        <h1>{t.share.kitTitle}</h1>
        <p className="muted">{t.share.kitHint}</p>
      </div>

      {me.data && isGuestProfile(me.data) ? (
        <Card>
          <div className="title">{t.guest.bannerTitle}</div>
          <div className="muted small">{t.guest.hostNudge}</div>
          <Link to="/profile#attach-email" className="btn secondary sm">
            {t.guest.attachCta}
          </Link>
        </Card>
      ) : null}

      <Card>
        <div className="title">{event.title}</div>
        <div className="muted">{formatRange(event.startsAt, event.endsAt, event.timezone, locale)}</div>
        <div className="muted">{event.venue.name}</div>
        {event.venue.address ? <div className="muted small">{event.venue.address}</div> : null}
        <div className="small">{feeText(event, t, locale)}</div>
        <div className="muted small">{left > 0 ? t.share.spotsLeft(left) : t.share.full(event.waitlistCount)}</div>
        <div className="small" style={{ wordBreak: 'break-all' }}>
          {url}
        </div>
        <div className="muted small">
          {event.visibility === 'public' ? t.share.modePublic : t.share.modeLink} ·{' '}
          <Link to={`/e/${event.eventId}/edit`}>{t.share.editVisibility}</Link>
        </div>
        <div className="row">
          <Button onClick={() => void shareLink()}>{t.share.link}</Button>
          <Button variant="secondary" onClick={copyRoster}>
            {t.share.copyRoster}
          </Button>
        </div>
      </Card>

      <Card>
        <div className="muted small">{t.share.preview}</div>
        <pre className="preview">{text}</pre>
      </Card>

      <Button variant="ghost" block onClick={() => navigate(`/e/${event.eventId}`, { replace: true })}>
        {t.share.openEvent}
      </Button>
      {env.devAuth ? <span className="muted small">dev</span> : null}
    </div>
  );
}
