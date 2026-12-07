import { useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { useEvent, useMe } from '@/api/hooks';
import { EventForm } from '@/components/EventForm';
import { Screen } from '@/components/Screen';
import { HeroSkeleton } from '@/components/Skeleton';

export default function NewEventScreen() {
  const { duplicateOf } = useLocalSearchParams<{ duplicateOf?: string }>();
  const me = useMe();
  const source = useEvent(duplicateOf || undefined);
  if (duplicateOf && source.isLoading) {
    return (
      <Screen>
        <HeroSkeleton />
      </Screen>
    );
  }
  return (
    <View style={styles.root}>
      <EventForm mode="create" initial={source.data?.event} me={me.data} />
    </View>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });
