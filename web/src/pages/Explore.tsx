import type { EventSummary } from '@badmintonsmash/shared';
import { Fragment, useState } from 'react';

import { usePublicEvents } from '@/api/hooks';
import { EventCard } from '@/components/EventCard';
import { IconCompass } from '@/components/Icons';
import { Banner, Empty, SkeletonCard } from '@/components/ui';
import { useLocale, useT } from '@/i18n';
import { errorMessage } from '@/lib/errors';
import { formatDate } from '@/lib/format';
import { useDocumentTitle } from '@/lib/title';

/** Group by calendar day in each session's own time zone; headers only when more than one day is present. */
function groupByDay(items: EventSummary[], locale: ReturnType<typeof useLocale>): { label: string; items: EventSummary[] }[] {
  const groups: { label: string; items: EventSummary[] }[] = [];
  for (const e of items) {
    const label = formatDate(e.startsAt, e.timezone, locale);
    const last = groups[groups.length - 1];
    if (last && last.label === label) last.items.push(e);
    else groups.push({ label, items: [e] });
  }
  return groups;
}

export function ExplorePage() {
  const t = useT();
  useDocumentTitle(t.nav.explore);
  const locale = useLocale();
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  const list = usePublicEvents(q);
  const groups = list.data ? groupByDay(list.data.items, locale) : [];
  return (
    <>
      <h1>{t.explore.title}</h1>
      <form
        className="search"
        onSubmit={(e) => {
          e.preventDefault();
          setQ(text.trim());
        }}>
        <input className="input" type="search" placeholder={t.explore.search} value={text} onChange={(e) => setText(e.target.value)} />
      </form>
      {list.isPending ? (
        <>
          <SkeletonCard />
          <SkeletonCard />
        </>
      ) : null}
      {list.error ? <Banner tone="error">{errorMessage(list.error)}</Banner> : null}
      {list.data && list.data.items.length === 0 ? <Empty icon={<IconCompass />}>{t.explore.empty}</Empty> : null}
      {groups.map((g) => (
        <Fragment key={g.label}>
          {groups.length > 1 ? <div className="day-header">{g.label}</div> : null}
          {g.items.map((e) => (
            <EventCard key={e.eventId} e={e} />
          ))}
        </Fragment>
      ))}
    </>
  );
}
