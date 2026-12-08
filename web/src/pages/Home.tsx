import type { EventScope } from '@badmintonsmash/shared';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';

import { useEvents, useMe, usePublicEvents } from '@/api/hooks';
import { useEnsureIdentity } from '@/auth/identity';
import { useSession } from '@/auth/session';
import { EventCard } from '@/components/EventCard';
import { IconPlus, IconUsers } from '@/components/Icons';
import { Banner, Card, Empty, Segmented, SkeletonCard } from '@/components/ui';
import { useT } from '@/i18n';
import { errorMessage } from '@/lib/errors';
import { useDocumentTitle } from '@/lib/title';

export function HomePage() {
  const t = useT();
  useDocumentTitle(t.nav.home);
  const navigate = useNavigate();
  const ensure = useEnsureIdentity();
  const { session } = useSession();
  const signedOut = session.status === 'signedOut';
  const me = useMe();
  const [scope, setScope] = useState<EventScope>('upcoming');
  const q = useEvents(scope);
  const pub = usePublicEvents('');
  const empty = { upcoming: t.home.emptyUpcoming, hosting: t.home.emptyHosting, past: t.home.emptyPast }[scope];
  const items = (q.data?.items ?? []).filter((e) => scope === 'past' || e.status !== 'cancelled');

  const startCreate = async () => {
    if (await ensure()) navigate('/events/new');
  };
  const fab = (
    <button type="button" className="btn fab" onClick={() => void startCreate()}>
      <IconPlus /> {t.home.newEvent}
    </button>
  );

  if (signedOut) {
    return (
      <>
        <h1>{t.appName}</h1>
        <Card>
          <div className="strong">{t.guest.welcomeTitle}</div>
          <div className="muted">{t.guest.welcomeBody}</div>
          <Link to="/sign-in" className="btn ghost sm" style={{ alignSelf: 'flex-start' }}>
            {t.guest.haveAccount}
          </Link>
        </Card>
        <h2>{t.home.publicUpcoming}</h2>
        {pub.isPending ? <SkeletonCard /> : null}
        {pub.error ? <Banner tone="error">{errorMessage(pub.error)}</Banner> : null}
        {pub.data ? (pub.data.items.length === 0 ? <Empty icon={<IconUsers />}>{t.explore.empty}</Empty> : pub.data.items.map((e) => <EventCard key={e.eventId} e={e} />)) : null}
        {fab}
      </>
    );
  }

  return (
    <>
      <h1>{me.data?.displayName?.trim() ? t.home.greeting(me.data.displayName.trim()) : t.appName}</h1>
      <Segmented
        value={scope}
        onChange={setScope}
        options={[
          { value: 'upcoming', label: t.home.upcoming },
          { value: 'hosting', label: t.home.hosting },
          { value: 'past', label: t.home.past },
        ]}
      />
      {q.isPending ? (
        <>
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </>
      ) : null}
      {q.error ? <Banner tone="error">{errorMessage(q.error)}</Banner> : null}
      {q.data ? (items.length === 0 ? <Empty icon={<IconUsers />}>{empty}</Empty> : items.map((e) => <EventCard key={e.eventId} e={e} />)) : null}
      {fab}
    </>
  );
}
