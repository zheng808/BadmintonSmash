import { Navigate, useParams } from 'react-router-dom';

import { useEvent, useMe } from '@/api/hooks';
import { useSession } from '@/auth/session';
import { EventForm } from '@/components/EventForm';
import { Banner, Spinner } from '@/components/ui';
import { errorMessage } from '@/lib/errors';

/**
 * Open to everyone; a signed-out host is asked for a nickname when they save. The form must stay
 * mounted while the profile loads after that sign-in, or the in-flight create loses its navigation.
 */
export function EventNewPage() {
  const { session } = useSession();
  const me = useMe();
  if (session.status === 'loading') return <Spinner />;
  return <EventForm mode="create" me={me.data} />;
}

export function EventEditPage() {
  const { id = '' } = useParams();
  const q = useEvent(id);
  if (q.isPending) return <Spinner />;
  if (q.error) return <Banner tone="error">{errorMessage(q.error)}</Banner>;
  if (q.data.kind !== 'detail' || !q.data.detail.me.isHost) return <Navigate to={`/e/${id}`} replace />;
  return <EventForm mode="edit" initial={q.data.detail.event} />;
}
