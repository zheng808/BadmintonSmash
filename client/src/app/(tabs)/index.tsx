import type { EventScope, EventSummary } from '@badmintonsmash/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useEvents, useMe, usePublicEvents } from '@/api/hooks';
import { useSession } from '@/auth/session';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { EmptyState } from '@/components/EmptyState';
import { ErrorBanner } from '@/components/ErrorBanner';
import { AppText } from '@/components/AppText';
import { EventCard } from '@/components/EventCard';
import { Icon } from '@/components/Icon';
import { LanguageToggle } from '@/components/LanguageToggle';
import { LargeTitle } from '@/components/LargeTitle';
import { Screen } from '@/components/Screen';
import { SegmentedControl } from '@/components/SegmentedControl';
import { ListSkeleton } from '@/components/Skeleton';
import { Tappable } from '@/components/Tappable';
import { Elevation, FontFamily, Radius, Spacing, Type } from '@/constants/theme';
import { useResponsive } from '@/hooks/use-responsive';
import { useTheme } from '@/hooks/use-theme';
import { useT } from '@/i18n';
import { errorDetail, errorMessage } from '@/lib/errors';

export default function HomeScreen() {
  const t = useT();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { isWide } = useResponsive();
  const { session } = useSession();
  const signedIn = session.status === 'signedIn';
  const [scope, setScope] = useState<EventScope>('upcoming');
  const mine = useEvents(scope);
  const pub = usePublicEvents('', !signedIn);
  const q = signedIn ? mine : pub;
  const me = useMe();
  const greeting = signedIn && me.data?.displayName ? t.home.greeting(me.data.displayName) : t.home.greetingAnon;
  const empty = {
    upcoming: { title: t.home.emptyUpcoming, action: t.tabs.explore, go: () => router.navigate('/explore') },
    hosting: { title: t.home.emptyHosting, action: t.home.newEvent, go: () => router.push('/events/new') },
    past: { title: t.home.emptyPast, action: undefined, go: undefined },
  }[scope];

  return (
    <Screen scroll={false}>
      <FlatList<EventSummary>
        data={q.data?.items ?? []}
        keyExtractor={(e) => e.eventId}
        renderItem={({ item }) => <EventCard item={item} />}
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          <LargeTitle title={greeting} right={<LanguageToggle />}>
            {!signedIn ? (
              <Card tone="primary">
                <AppText variant="bodyStrong">{t.home.welcomeBody}</AppText>
                <Button title={t.guest.haveAccount} variant="ghost" size="sm" onPress={() => router.push({ pathname: '/(auth)/sign-in', params: { redirect: '/' } })} />
              </Card>
            ) : null}
            {signedIn ? (
            <SegmentedControl
              options={[
                { value: 'upcoming', label: t.home.upcoming },
                { value: 'hosting', label: t.home.hosting },
                { value: 'past', label: t.home.past },
              ]}
              value={scope}
              onChange={setScope}
            />
            ) : null}
            {q.isError ? <ErrorBanner message={errorMessage(q.error)} detail={errorDetail(q.error)} onRetry={() => void q.refetch()} /> : null}
          </LargeTitle>
        }
        ListEmptyComponent={
          q.isLoading ? <ListSkeleton /> : q.isError ? undefined : signedIn ? <EmptyState title={empty.title} icon="calendar-outline" actionTitle={empty.action} onAction={empty.go} /> : <EmptyState title={t.explore.empty} icon="compass-outline" />
        }
        refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => void q.refetch()} tintColor={theme.primary} />}
      />
      <Tappable
        accessibilityLabel={t.home.newEvent}
        onPress={() => router.push('/events/new')}
        style={[styles.fab, { backgroundColor: theme.primary, bottom: Spacing.x5 + (isWide ? insets.bottom : 0) }, Elevation.fab]}>
        <Icon name="add" size={22} color={theme.onPrimary} />
        <Text style={[Type.bodyStrong, { color: theme.onPrimary, fontFamily: FontFamily }]}>{t.home.newEvent}</Text>
      </Tappable>
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { gap: Spacing.x3, paddingBottom: 120 },
  fab: { position: 'absolute', right: Spacing.x4, minHeight: 56, paddingHorizontal: Spacing.x5, paddingLeft: Spacing.x4, borderRadius: Radius.pill, flexDirection: 'row', alignItems: 'center', gap: Spacing.x2 },
});
