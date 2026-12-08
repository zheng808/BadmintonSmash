import { Link } from 'react-router-dom';

import { useT } from '@/i18n';
import { useDocumentTitle } from '@/lib/title';

export function NotFoundPage() {
  const t = useT();
  useDocumentTitle(t.common.notFoundTitle);
  return (
    <div className="empty">
      <h1>{t.common.notFoundTitle}</h1>
      <Link to="/" className="btn">
        {t.common.goHome}
      </Link>
    </div>
  );
}
