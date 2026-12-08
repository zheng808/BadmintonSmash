import type { EventSummary } from '@badmintonsmash/shared';
import { Link } from 'react-router-dom';

import { useMe } from '@/api/hooks';
import { IconClock, IconPin, IconUser } from '@/components/Icons';
import { LevelChip } from '@/components/LevelChip';
import { Chip, Meter } from '@/components/ui';
import { useLocale, useT } from '@/i18n';
import { feeText } from '@/lib/fee';
import { formatDateParts, formatTime } from '@/lib/format';

export function EventCard({ e }: { e: EventSummary }) {
  const t = useT();
  const locale = useLocale();
  const me = useMe();
  const mine = me.data?.userId === e.hostId; // host-only pill; undefined when signed out
  const d = formatDateParts(e.startsAt, e.timezone, locale);
  const left = e.capacity - e.confirmedCount;
  const fee = feeText(e, t, locale, false);
  const spots = left > 0 ? t.event.spotsLeft(left) : `${t.event.full}${e.waitlistCount > 0 ? ` · ${t.event.waitlistCount(e.waitlistCount)}` : ''}`;
  return (
    <Link to={`/e/${e.eventId}`} className="event-card">
      <div className="date-block" aria-hidden>
        <span>{d.weekday}</span>
        <span className="day">{d.day}</span>
        <span>{d.month}</span>
      </div>
      <div className="event-main">
        <div className="title-row">
          <span className="heading">{e.title}</span>
          <LevelChip level={e.level} />
          {e.status !== 'open' ? <StatusChip status={e.status} /> : null}
          {mine ? <VisibilityChip visibility={e.visibility} /> : null}
        </div>
        <div className="meta">
          <IconPin />
          <span>{e.venue.name}</span>
        </div>
        <div className="meta">
          <IconUser />
          <span>{e.hostDisplayName}</span>
        </div>
        <div className="meta">
          <IconClock />
          <span>
            {formatTime(e.startsAt, e.timezone, locale)}–{formatTime(e.endsAt, e.timezone, locale)} · {fee}
          </span>
        </div>
        <div className="row nowrap">
          <div className="grow">
            <Meter value={e.confirmedCount} max={e.capacity} />
          </div>
          <span className="caption muted num">{spots}</span>
          {e.mySignupStatus ? <Chip tone={e.mySignupStatus === 'confirmed' ? 'ok' : e.mySignupStatus === 'waitlisted' ? 'warn' : undefined}>{t.signup[e.mySignupStatus]}</Chip> : null}
        </div>
      </div>
    </Link>
  );
}

export function StatusChip({ status }: { status: EventSummary['status'] }) {
  const t = useT();
  const tone = status === 'open' ? 'ok' : status === 'cancelled' ? 'danger' : status === 'draft' ? 'warn' : undefined;
  return <Chip tone={tone}>{t.status[status]}</Chip>;
}

/** Host-only pill: listed in Explore (public) or reachable by link only. Never shown to non-hosts. */
export function VisibilityChip({ visibility }: { visibility: EventSummary['visibility'] }) {
  const t = useT();
  return visibility === 'public' ? <Chip tone="primary">{t.event.visibilityPublic}</Chip> : <Chip>{t.event.visibilityLink}</Chip>;
}
