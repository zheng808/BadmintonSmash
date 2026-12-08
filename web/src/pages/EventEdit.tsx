import { useRef } from 'react';
import { Navigate, useParams } from 'react-router-dom';

import { useEvent, useMe } from '@/api/hooks';
import { useSession } from '@/auth/session';
import { EventForm } from '@/components/EventForm';
import { Banner, Spinner } from '@/components/ui';
import { useT } from '@/i18n';
import { errorMessage } from '@/lib/errors';
import { useDocumentTitle } from '@/lib/title';

/**
 * Open to everyone; a signed-out host is asked for a nickname when they save. The form must stay
 * mounted while the profile loads after that sign-in, or the in-flight create loses its navigation.
 */
export function EventNewPage() {
  const { session } = useSession();
  const me = useMe();
  const t = useT();
  useDocumentTitle(t.form.newEvent);
  // Once the form is on screen it stays mounted: a session refresh (status back to "loading" for a
  // moment) must never unmount it and wipe what the host has typed.
  const shown = useRef(false);
  if (session.status === 'loading' && !shown.current) return <Spinner />;
  shown.current = true;
  return <EventForm mode="create" me={me.data} />;
}

export function EventEditPage() {
  const { id = '' } = useParams();
  const q = useEvent(id);
  useDocumentTitle(q.data?.kind === 'detail' ? q.data.detail.event.title : undefined);
  if (q.isPending) return <Spinner />;
  if (q.error) return <Banner tone="error">{errorMessage(q.error)}</Banner>;
  if (q.data.kind !== 'detail' || !q.data.detail.me.isHost) return <Navigate to={`/e/${id}`} replace />;
  return <EventForm mode="edit" initial={q.data.detail.event} />;
}
