import { useNavigation } from 'expo-router';
import { useEffect } from 'react';
import { Platform } from 'react-native';

/** Sets the header title and (on web) document.title; restores the previous document title on leave. */
export function useScreenTitle(title: string | undefined, opts: { header?: boolean } = {}): void {
  const navigation = useNavigation();
  const header = opts.header ?? true;
  useEffect(() => {
    if (!title) return undefined;
    if (header) navigation.setOptions({ title });
    if (Platform.OS !== 'web' || typeof document === 'undefined') return undefined;
    const prev = document.title;
    document.title = title;
    return () => {
      document.title = prev;
    };
  }, [title, header, navigation]);
}
