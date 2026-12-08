import { useEffect } from 'react';

const APP = 'BadmintonSmash';

/** Browser tab title for the current page; every page sets its own so nothing stale survives navigation. */
export function useDocumentTitle(title: string | undefined): void {
  useEffect(() => {
    document.title = title ? `${title} · ${APP}` : APP;
  }, [title]);
}
