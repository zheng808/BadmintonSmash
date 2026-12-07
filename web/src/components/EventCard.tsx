import type { EventSummary } from '@badmintonsmash/shared';
import { Link } from 'react-router-dom';

import { IconClock, IconPin, IconUser } from '@/components/Icons';
import { LevelChip } from '@/components/LevelChip';
import { Chip, Meter } from '@/components/ui';
import { useLocale, useT } from '@/i18n';
import { formatCents, formatDateParts, formatTime } from '@/lib/format';

export function EventCard({ e }: { e: EventSummary }) {
  const t = useT();
  const locale = useLocale();
  const d = formatDateParts(e.startsAt, e.timezone, locale);
  const left = e.capacity - e.confirmedCount;
  const fee =
    e.fee.mode === 'fixed' && e.fee.fixedAmountCents !== undefined ? t.event.feeFixed(formatCents(e.fee.fixedAmountCents, e.fee.currency, locale)) : t.event.feeSettleAfter;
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
