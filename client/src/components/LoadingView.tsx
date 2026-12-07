import { ListSkeleton } from '@/components/Skeleton';

/** Default loading placeholder: three skeleton cards (spinners are reserved for buttons). */
export function LoadingView({ count = 3 }: { count?: number }) {
  return <ListSkeleton count={count} />;
}
