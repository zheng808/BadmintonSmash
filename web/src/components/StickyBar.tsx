import type { ReactNode } from 'react';

/** Bottom action bar: helper text on the left, the one primary action on the right. Sticks to the viewport bottom. */
export function StickyBar({ title, helper, children }: { title?: string; helper?: string; children: ReactNode }) {
  return (
    <div className="sticky-bar" role="region">
      <div className="helper">
        {title ? <strong>{title}</strong> : null}
        {helper}
      </div>
      {children}
    </div>
  );
}
