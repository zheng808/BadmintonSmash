import { effectiveTimeZone, type EventSummary } from '@badmintonsmash/shared';
import { useEffect, useMemo, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';

import { usePublicEvents } from '@/api/hooks';
import { AppText } from '@/components/AppText';
import { EmptyState } from '@/components/EmptyState';
import { ErrorBanner } from '@/components/ErrorBanner';
import { EventCard } from '@/components/EventCard';
import { LanguageToggle } from '@/components/LanguageToggle';
import { LargeTitle } from '@/components/LargeTitle';
import { Screen } from '@/components/Screen';
import { ListSkeleton } from '@/components/Skeleton';
import { TextField } from '@/components/TextField';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { dateLocale, useLocale, useT } from '@/i18n';
import { errorDetail, errorMessage } from '@/lib/errors';

type Row = { kind: 'header'; key: string; label: string } | { kind: 'event'; key: string; item: EventSummary };

/** Day key and label in the event's own time zone; the year is shown only when it is not the current one. */
function dayOf(iso: string, zone: string, locale: string): { key: string; label: string } {
  const d = new Date(iso);
  const timeZone = effectiveTimeZone(zone, d);
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(d);
  const get = (t: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === t)?.value ?? '';
  const key = `${get('year')}-${get('month')}-${get('day')}`;
  const sameYear = get('year') === String(new Date().getFullYear());
  const label = new Intl.DateTimeFormat(locale, { timeZone, month: 'long', day: 'numeric', weekday: 'short', ...(sameYear ? {} : { year: 'numeric' }) }).format(d);
  return { key, label };
}

/** Flat rows with a day header when the list spans more than one day. */
function groupByDay(items: EventSummary[], locale: string): Row[] {
  const days = new Map<string, { label: string; events: EventSummary[] }>();
  for (const e of items) {
    const { key, label } = dayOf(e.startsAt, e.timezone, locale);
    const bucket = days.get(key) ?? { label, events: [] };
    bucket.events.push(e);
    days.set(key, bucket);
  }
  if (days.size <= 1) return items.map((item) => ({ kind: 'event', key: item.eventId, item }));
  const rows: Row[] = [];
  for (const [key, { label, events }] of days) {
    rows.push({ kind: 'header', key: `h:${key}`, label });
    for (const item of events) rows.push({ kind: 'event', key: item.eventId, item });
  }
  return rows;
}

export default function ExploreScreen() {
  const t = useT();
  const theme = useTheme();
  const locale = dateLocale(useLocale());
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  useEffect(() => {
    const id = setTimeout(() => setQ(text.trim()), 300);
    return () => clearTimeout(id);
  }, [text]);
  const query = usePublicEvents(q);
  const rows = useMemo(() => groupByDay(query.data?.items ?? [], locale), [query.data?.items, locale]);

  return (
    <Screen scroll={false}>
      <LargeTitle title={t.explore.title} right={<LanguageToggle />} />
      <FlatList<Row>
        data={rows}
        keyExtractor={(r) => r.key}
        renderItem={({ item }) =>
          item.kind === 'header' ? (
            <AppText variant="label" style={styles.dayHeader}>
              {item.label}
            </AppText>
          ) : (
            <EventCard item={item.item} />
          )
        }
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
        stickyHeaderIndices={[0]}
        ListHeaderComponent={
          <View style={[styles.search, { backgroundColor: theme.bg }]}>
            <TextField placeholder={t.explore.search} value={text} onChangeText={setText} autoCapitalize="none" returnKeyType="search" accessibilityLabel={t.explore.search} />
            {query.isError ? <ErrorBanner message={errorMessage(query.error)} detail={errorDetail(query.error)} onRetry={() => void query.refetch()} /> : null}
          </View>
        }
        ListEmptyComponent={query.isLoading ? <ListSkeleton /> : query.isError ? undefined : <EmptyState title={t.explore.empty} icon="compass-outline" />}
        refreshControl={<RefreshControl refreshing={query.isRefetching} onRefresh={() => void query.refetch()} tintColor={theme.primary} />}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { gap: Spacing.x3, paddingBottom: Spacing.x10 },
  search: { paddingBottom: Spacing.x3, gap: Spacing.x3 },
  dayHeader: { paddingTop: Spacing.x2 },
});
