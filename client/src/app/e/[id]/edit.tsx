import { useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { useEvent, useMe } from '@/api/hooks';
import { EmptyState } from '@/components/EmptyState';
import { ErrorBanner } from '@/components/ErrorBanner';
import { EventForm } from '@/components/EventForm';
import { Screen } from '@/components/Screen';
import { HeroSkeleton } from '@/components/Skeleton';
import { useT } from '@/i18n';
import { errorMessage } from '@/lib/errors';

export default function EditEventScreen() {
  const t = useT();
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useEvent(id);
  const me = useMe();
  if (q.isLoading || q.isError || !q.data || !q.data.me.isHost) {
    return (
      <Screen>
        {q.isLoading ? <HeroSkeleton /> : null}
        {q.isError ? <ErrorBanner message={errorMessage(q.error)} onRetry={() => void q.refetch()} /> : null}
        {q.data && !q.data.me.isHost ? <EmptyState title={t.event.notFound} icon="lock-closed-outline" /> : null}
      </Screen>
    );
  }
  return (
    <View style={styles.root}>
      <EventForm mode="edit" initial={q.data.event} me={me.data} />
    </View>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });
