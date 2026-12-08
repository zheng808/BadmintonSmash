import {
  COMMON_TIMEZONES,
  DEFAULT_TIMEZONE,
  effectiveTimeZone,
  CreateEventInput,
  Currency,
  UpdateEventInput,
  type CreateEventForm,
  type Event,
  type EventDetail,
  type FeeMode,
  type Profile,
  type SkillLevel,
  type UpdateEventInput as UpdateEventPatch,
  type Venue,
  type Visibility,
} from '@badmintonsmash/shared';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';

import { api } from '@/api/client';
import { useCreateEvent, useEvents, useUpdateEvent } from '@/api/hooks';
import { useEnsureIdentity } from '@/auth/identity';
import { useToast } from '@/components/Toast';
import { VenuePicker } from '@/components/VenuePicker';
import { Banner, Button, Card, Check, Collapsible, Field, Segmented } from '@/components/ui';
import { useT } from '@/i18n';
import { addHoursIso, deviceTimezone, isoToZonedLocal, nextRoundHourIso, zonedLocalToIso } from '@/lib/datetime';
import { errorMessage, issuesToFieldErrors } from '@/lib/errors';
import { centsToInput, parseMoney } from '@/lib/format';

interface FormState {
  title: string;
  description: string;
  venue: Venue;
  startsAt?: string;
  endsAt?: string;
  timezone: string;
  capacity: string;
  courts: string;
  level: SkillLevel | '';
  shuttleBrand: string;
  visibility: Visibility;
  useWindow: boolean;
  signupOpensAt?: string;
  signupClosesAt?: string;
  cancelDeadlineHours: string;
  feeMode: FeeMode;
  currency: Currency;
  fixedAmount: string;
  estimate: string;
  hostIsPlaying: boolean;
  draft: boolean;
}

const WEEK_MS = 7 * 24 * 3_600_000;
const REPEAT_MIN = 2;
const REPEAT_MAX = 12;

function defaults(me: Profile | undefined): FormState {
  const start = nextRoundHourIso(24);
  return {
    title: '',
    description: '',
    venue: { name: '' },
    startsAt: start,
    endsAt: addHoursIso(start, 2),
    timezone: me?.eventDefaults?.timezone ?? DEFAULT_TIMEZONE,
    capacity: '12',
    courts: '',
    level: '',
    shuttleBrand: '',
    visibility: 'public',
    useWindow: false,
    cancelDeadlineHours: '',
    feeMode: 'settle_after',
    currency: me?.eventDefaults?.currency ?? 'CAD',
    fixedAmount: '',
    estimate: '',
    hostIsPlaying: true,
    draft: false,
  };
}

function fromEvent(e: Event): FormState {
  return {
    title: e.title,
    description: e.description ?? '',
    venue: e.venue,
    startsAt: e.startsAt,
    endsAt: e.endsAt,
    timezone: e.timezone,
    capacity: String(e.capacity),
    courts: e.courts ? String(e.courts) : '',
    level: e.level ?? '',
    shuttleBrand: e.shuttleBrand ?? '',
    visibility: e.visibility,
    useWindow: !!(e.signupOpensAt || e.signupClosesAt),
    signupOpensAt: e.signupOpensAt,
    signupClosesAt: e.signupClosesAt,
    cancelDeadlineHours: e.cancelDeadlineHours !== undefined ? String(e.cancelDeadlineHours) : '',
    feeMode: e.fee.mode,
    currency: e.fee.currency,
    fixedAmount: centsToInput(e.fee.fixedAmountCents),
    estimate: centsToInput(e.fee.estimateCents),
    hostIsPlaying: true,
    draft: e.status === 'draft',
  };
}

const shiftIso = (iso: string | undefined, ms: number) => (iso ? new Date(Date.parse(iso) + ms).toISOString() : undefined);

/** "复制上一局": the previous session's settings with every date moved forward by whole weeks until it is in the future. */
function fromTemplate(e: Event): FormState {
  const s = fromEvent(e);
  let shift = WEEK_MS;
  while (Date.parse(e.startsAt) + shift < Date.now()) shift += WEEK_MS;
  return {
    ...s,
    startsAt: shiftIso(e.startsAt, shift),
    endsAt: shiftIso(e.endsAt, shift),
    signupOpensAt: shiftIso(e.signupOpensAt, shift),
    signupClosesAt: shiftIso(e.signupClosesAt, shift),
    draft: false,
    hostIsPlaying: true,
  };
}

/** Week n of a repeating series: same settings, every date +7 days per week. */
function shiftInput(input: CreateEventInput, weeks: number): CreateEventInput {
  const ms = weeks * WEEK_MS;
  return {
    ...input,
    startsAt: shiftIso(input.startsAt, ms) ?? input.startsAt,
    endsAt: shiftIso(input.endsAt, ms) ?? input.endsAt,
    ...(input.signupOpensAt ? { signupOpensAt: shiftIso(input.signupOpensAt, ms) } : {}),
    ...(input.signupClosesAt ? { signupClosesAt: shiftIso(input.signupClosesAt, ms) } : {}),
  };
}

const INT = /^\d+$/;
/** The unsaved create form survives reloads, remounts and render errors; cleared once the session is created. */
const DRAFT_KEY = 'draft:event-new';
function readDraft(): FormState | undefined {
  try {
    const raw = sessionStorage.getItem(DRAFT_KEY);
    const d = raw ? (JSON.parse(raw) as FormState) : undefined;
    return d && typeof d.title === 'string' && d.venue && typeof d.venue.name === 'string' ? d : undefined;
  } catch {
    return undefined;
  }
}
function clearDraft(): void {
  try {
    sessionStorage.removeItem(DRAFT_KEY);
  } catch {
    // private mode
  }
}
/** Optional fields the PATCH contract clears with `null`. */
const NULLABLE_ON_UPDATE = new Set(['description', 'courts', 'level', 'shuttleBrand', 'signupOpensAt', 'signupClosesAt', 'cancelDeadlineHours']);

export function EventForm({ mode, initial, me }: { mode: 'create' | 'edit'; initial?: Event; me?: Profile }) {
  const t = useT();
  const toast = useToast();
  const navigate = useNavigate();
  const [s, setS] = useState<FormState>(() => (initial ? fromEvent(initial) : (mode === 'create' ? readDraft() : undefined) ?? defaults(me)));
  // Fields the user has typed in; late-arriving defaults (the profile) never overwrite these.
  const touched = useRef(new Set<keyof FormState>());
  useEffect(() => {
    if (mode !== 'create') return;
    try {
      sessionStorage.setItem(DRAFT_KEY, JSON.stringify(s));
    } catch {
      // private mode
    }
  }, [mode, s]);
  useEffect(() => {
    if (mode !== 'create' || !me) return;
    setS((prev) => ({
      ...prev,
      timezone: touched.current.has('timezone') ? prev.timezone : (me.eventDefaults?.timezone ?? prev.timezone),
      currency: touched.current.has('currency') ? prev.currency : (me.eventDefaults?.currency ?? prev.currency),
    }));
    // only when the profile first arrives
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me?.userId]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [advanced, setAdvanced] = useState(mode === 'edit');
  const [repeat, setRepeat] = useState(false);
  const [repeatCount, setRepeatCount] = useState(4);
  const [seriesBusy, setSeriesBusy] = useState(false);
  const [seriesError, setSeriesError] = useState<string | undefined>();
  const [copying, setCopying] = useState(false);
  const ensure = useEnsureIdentity();
  const create = useCreateEvent();
  const update = useUpdateEvent(initial?.eventId ?? '');
  // "复制上一局": the host's most recent session, upcoming or past.
  const hosting = useEvents('hosting');
  const past = useEvents('past');
  const lastHosted = useMemo(() => {
    if (!me) return undefined;
    const mine = [...(hosting.data?.items ?? []), ...(past.data?.items ?? [])].filter((e) => e.hostId === me.userId && e.status !== 'cancelled');
    mine.sort((a, b) => (a.startsAt < b.startsAt ? 1 : -1));
    return mine[0];
  }, [hosting.data, past.data, me]);
  const busy = create.isPending || update.isPending || seriesBusy;
  const error = seriesError ?? (create.error ? errorMessage(create.error) : update.error ? errorMessage(update.error) : undefined);
  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    touched.current.add(key);
    setS((prev) => ({ ...prev, [key]: value }));
  };

  // Zones offered: the device zone first, then the common list, plus whatever the session already uses.
  const tzOptions = useMemo(() => {
    const dev = deviceTimezone();
    const list = Array.from(new Set<string>([DEFAULT_TIMEZONE, dev, ...COMMON_TIMEZONES]));
    return list.includes(s.timezone) ? list : [s.timezone, ...list];
  }, [s.timezone]);
  const tzLabel = (zone: string) => {
    let offset = '';
    try {
      offset = new Intl.DateTimeFormat('en-US', { timeZone: effectiveTimeZone(zone, s.startsAt ?? Date.now()), timeZoneName: 'shortOffset' }).formatToParts(new Date(s.startsAt ?? Date.now())).find((p) => p.type === 'timeZoneName')?.value ?? '';
    } catch {
      // unknown zone: show the id alone
    }
    return [zone, offset, t.form.tzCity[zone]].filter(Boolean).join(' · ');
  };

  const dateField = (label: string, key: 'startsAt' | 'endsAt' | 'signupOpensAt' | 'signupClosesAt') => (
    <Field label={label} error={errors[key]}>
      <input className="input" type="datetime-local" value={isoToZonedLocal(s[key], s.timezone)} onChange={(e) => set(key, zonedLocalToIso(e.target.value, s.timezone))} />
    </Field>
  );

  const moneyField = (label: string, key: 'fixedAmount' | 'estimate', optional?: boolean) => (
    <Field label={label} error={errors.fee} optional={optional ? t.common.optional : undefined}>
      <input className="input" inputMode="decimal" placeholder="12.50" value={s[key]} onChange={(e) => set(key, e.target.value)} />
    </Field>
  );

  const copyLast = async () => {
    if (!lastHosted) return;
    setCopying(true);
    try {
      const d = await api.get<EventDetail>(`/events/${lastHosted.eventId}`);
      touched.current.clear();
      setS(fromTemplate(d.event));
      setErrors({});
      toast(t.form.copiedFrom(d.event.title));
    } catch (e) {
      setSeriesError(errorMessage(e));
    } finally {
      setCopying(false);
    }
  };

  const buildCandidate = (): CreateEventForm | undefined => {
    const local: Record<string, string> = {};
    if (!s.startsAt) local.startsAt = t.form.invalidDate;
    if (!s.endsAt) local.endsAt = t.form.invalidDate;
    if (!INT.test(s.capacity)) local.capacity = t.form.invalidNumber;
    if (s.courts && !INT.test(s.courts)) local.courts = t.form.invalidNumber;
    if (s.cancelDeadlineHours && !INT.test(s.cancelDeadlineHours)) local.cancelDeadlineHours = t.form.invalidNumber;
    if (s.useWindow && s.startsAt) {
      const startMs = Date.parse(s.startsAt);
      const after = (v?: string) => v !== undefined && Date.parse(v) > startMs;
      if (after(s.signupOpensAt) || after(s.signupClosesAt)) local.signupClosesAt = t.form.windowBeforeStart;
    }
    const fixedAmountCents = s.feeMode === 'fixed' ? parseMoney(s.fixedAmount) : undefined;
    const estimateCents = s.feeMode === 'settle_after' && s.estimate.trim() ? parseMoney(s.estimate) : undefined;
    if (s.feeMode === 'fixed' && fixedAmountCents === undefined) local.fee = t.form.invalidMoney;
    if (s.feeMode === 'settle_after' && s.estimate.trim() && estimateCents === undefined) local.fee = t.form.invalidMoney;
    if (mode === 'edit' && initial && INT.test(s.capacity) && Number(s.capacity) < initial.confirmedCount) {
      local.capacity = t.form.capacityBelowConfirmed(initial.confirmedCount);
    }
    if (Object.keys(local).length > 0) {
      setErrors(local);
      return undefined;
    }
    const venue: Venue = { ...s.venue, name: s.venue.name.trim(), address: s.venue.address?.trim() || undefined, mapUrl: s.venue.mapUrl?.trim() || undefined };
    return {
      title: s.title,
      description: s.description.trim() || undefined,
      venue,
      startsAt: s.startsAt ?? '',
      endsAt: s.endsAt ?? '',
      timezone: s.timezone.trim(),
      capacity: Number(s.capacity),
      courts: s.courts ? Number(s.courts) : undefined,
      level: s.level || undefined,
      shuttleBrand: s.shuttleBrand.trim() || undefined,
      visibility: s.visibility,
      signupOpensAt: s.useWindow ? s.signupOpensAt : undefined,
      signupClosesAt: s.useWindow ? s.signupClosesAt : undefined,
      cancelDeadlineHours: s.cancelDeadlineHours ? Number(s.cancelDeadlineHours) : undefined,
      fee: { mode: s.feeMode, currency: s.currency, fixedAmountCents, estimateCents },
      hostIsPlaying: s.hostIsPlaying,
      draft: s.draft,
    };
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const candidate = buildCandidate();
    if (!candidate) return;
    // Nobody logs in up front: a signed-out host picks a nickname here and the save continues.
    if (!(await ensure())) return;
    if (mode === 'create') {
      const parsed = CreateEventInput.safeParse(candidate);
      if (!parsed.success) {
        setErrors(issuesToFieldErrors(parsed.error.issues));
        return;
      }
      setErrors({});
      setSeriesError(undefined);
      if (!repeat) {
        // Land on the share kit: the link and the 接龙 text are what the host needs next.
        create.mutate(parsed.data, {
          onSuccess: (d) => {
            clearDraft();
            navigate(`/e/${d.event.eventId}/share`, { replace: true });
          },
        });
        return;
      }
      // Weekly series: the same session N times, 7 days apart, created one after another; the share kit of the first one is where the host lands.
      setSeriesBusy(true);
      const ids: string[] = [];
      try {
        for (let week = 0; week < repeatCount; week += 1) {
          const d = await create.mutateAsync(shiftInput(parsed.data, week));
          ids.push(d.event.eventId);
        }
        clearDraft();
        toast(t.form.createdSeries(ids.length));
        navigate(`/e/${ids[0]}/share`, { replace: true });
      } catch (err) {
        setSeriesError(ids.length > 0 ? t.form.seriesFailed(ids.length, errorMessage(err)) : errorMessage(err));
      } finally {
        setSeriesBusy(false);
      }
      return;
    }
    if (!initial) return;
    const { hostIsPlaying: _h, draft: _d, ...full } = candidate;
    const patch: Record<string, unknown> = {};
    const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
    const prev: Record<string, unknown> = {
      title: initial.title,
      description: initial.description,
      venue: initial.venue,
      startsAt: initial.startsAt,
      endsAt: initial.endsAt,
      timezone: initial.timezone,
      capacity: initial.capacity,
      courts: initial.courts,
      level: initial.level,
      shuttleBrand: initial.shuttleBrand,
      visibility: initial.visibility,
      signupOpensAt: initial.signupOpensAt,
      signupClosesAt: initial.signupClosesAt,
      cancelDeadlineHours: initial.cancelDeadlineHours,
      fee: initial.fee,
    };
    for (const [k, v] of Object.entries(full)) {
      if (same(v, prev[k])) continue;
      if (v === undefined) {
        if (NULLABLE_ON_UPDATE.has(k) && prev[k] !== undefined) patch[k] = null;
        continue;
      }
      patch[k] = v;
    }
    const parsed = UpdateEventInput.safeParse(patch);
    if (!parsed.success) {
      setErrors(issuesToFieldErrors(parsed.error.issues));
      return;
    }
    setErrors({});
    if (Object.keys(parsed.data).length === 0) {
      navigate(-1);
      return;
    }
    update.mutate(parsed.data as UpdateEventPatch, {
      onSuccess: () => {
        toast(t.common.saved);
        navigate(`/e/${initial.eventId}`, { replace: true });
      },
    });
  };

  return (
    <form className="stack" onSubmit={(e) => void submit(e)}>
      <div className="row between">
        <h1>{mode === 'create' ? t.form.newEvent : t.form.editEvent}</h1>
        {mode === 'create' && lastHosted ? (
          <Button variant="tonal" small loading={copying} onClick={() => void copyLast()}>
            {t.form.copyLast}
          </Button>
        ) : null}
      </div>
      {error ? <Banner tone="error">{error}</Banner> : null}
      <Card>
        <h2>{t.form.sections.basics}</h2>
        <Field label={t.form.title} error={errors.title}>
          <input className="input" value={s.title} maxLength={80} placeholder={t.form.titlePlaceholder} onChange={(e) => set('title', e.target.value)} />
        </Field>
        <Field label={t.form.description} optional={t.common.optional} error={errors.description}>
          <textarea className="input" value={s.description} maxLength={2000} onChange={(e) => set('description', e.target.value)} />
        </Field>
      </Card>
      <Card>
        <h2>{t.form.sections.when}</h2>
        <VenuePicker value={s.venue} onChange={(v) => set('venue', v)} error={errors.venue} />
        {dateField(t.form.startsAt, 'startsAt')}
        {dateField(t.form.endsAt, 'endsAt')}
        <Field label={t.form.timezone} error={errors.timezone} hint={t.form.tzCaption}>
          <select className="input" value={s.timezone} onChange={(e) => set('timezone', e.target.value)}>
            {tzOptions.map((z) => (
              <option key={z} value={z}>
                {tzLabel(z)}
              </option>
            ))}
          </select>
        </Field>
      </Card>
      <Card>
        <h2>{t.form.sections.signups}</h2>
        <div className="row">
          <Field label={t.form.capacity} error={errors.capacity}>
            <input className="input" inputMode="numeric" value={s.capacity} onChange={(e) => set('capacity', e.target.value)} />
          </Field>
          <Field label={t.form.courts} optional={t.common.optional} error={errors.courts}>
            <input className="input" inputMode="numeric" value={s.courts} onChange={(e) => set('courts', e.target.value)} />
          </Field>
        </div>
        <Check
          label={
            <>
              <span>{t.form.publicToggle}</span>
              <span className="caption muted" style={{ display: 'block' }}>
                {t.form.publicToggleHint}
              </span>
            </>
          }
          checked={s.visibility === 'public'}
          onChange={(v) => set('visibility', v ? 'public' : 'link')}
        />
        <Segmented
          label={t.form.fee}
          value={s.feeMode}
          onChange={(v) => set('feeMode', v)}
          options={[
            { value: 'fixed', label: t.form.feeFixed },
            { value: 'settle_after', label: t.form.feeSettleAfter },
          ]}
        />
        <Segmented label={t.form.currency} value={s.currency} onChange={(v) => set('currency', v)} options={Currency.options.map((c) => ({ value: c, label: c }))} />
        {s.feeMode === 'fixed' ? moneyField(t.form.fixedAmount, 'fixedAmount') : moneyField(t.form.estimate, 'estimate', true)}
        {mode === 'create' ? <Check label={t.form.hostIsPlaying} checked={s.hostIsPlaying} onChange={(v) => set('hostIsPlaying', v)} /> : null}
      </Card>
      <Collapsible title={t.form.sections.advanced} open={advanced} onToggle={() => setAdvanced((v) => !v)}>
        <Segmented
          label={t.form.level}
          value={s.level}
          onChange={(v) => set('level', v)}
          options={[
            { value: '', label: t.level.notSet },
            { value: 'beginner', label: t.level.beginner },
            { value: 'intermediate', label: t.level.intermediate },
            { value: 'advanced', label: t.level.advanced },
          ]}
        />
        <Field label={t.form.shuttleBrand} optional={t.common.optional} error={errors.shuttleBrand}>
          <input className="input" value={s.shuttleBrand} maxLength={60} placeholder="Yonex AS-50" onChange={(e) => set('shuttleBrand', e.target.value)} />
        </Field>
        <Check label={t.form.useWindow} checked={s.useWindow} onChange={(v) => set('useWindow', v)} />
        {s.useWindow ? (
          <>
            {dateField(t.form.signupOpensAt, 'signupOpensAt')}
            {dateField(t.form.signupClosesAt, 'signupClosesAt')}
          </>
        ) : null}
        <Field label={t.form.cancelDeadline} optional={t.common.optional} error={errors.cancelDeadlineHours}>
          <input className="input" inputMode="numeric" value={s.cancelDeadlineHours} onChange={(e) => set('cancelDeadlineHours', e.target.value)} />
        </Field>
        {mode === 'create' ? <Check label={t.form.draft} checked={s.draft} onChange={(v) => set('draft', v)} /> : null}
      </Collapsible>
      {mode === 'create' ? (
        <Card>
          <Check
            label={
              <>
                <span>{t.form.repeatWeekly}</span>
                <span className="caption muted" style={{ display: 'block' }}>
                  {t.form.repeatHint}
                </span>
              </>
            }
            checked={repeat}
            onChange={setRepeat}
          />
          {repeat ? (
            <div className="row" role="group" aria-label={t.form.repeatWeekly}>
              <Button variant="secondary" small disabled={repeatCount <= REPEAT_MIN} onClick={() => setRepeatCount((n) => Math.max(REPEAT_MIN, n - 1))} aria-label="−">
                −
              </Button>
              <span className="num strong" aria-live="polite">
                {t.form.repeatCount(repeatCount)}
              </span>
              <Button variant="secondary" small disabled={repeatCount >= REPEAT_MAX} onClick={() => setRepeatCount((n) => Math.min(REPEAT_MAX, n + 1))} aria-label="+">
                +
              </Button>
            </div>
          ) : null}
        </Card>
      ) : null}
      <Button type="submit" block large loading={busy}>
        {mode === 'create' ? t.form.create : t.form.saveChanges}
      </Button>
    </form>
  );
}
