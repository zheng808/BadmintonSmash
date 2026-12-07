import type { ButtonHTMLAttributes, ReactNode } from 'react';

import { IconChevronDown } from '@/components/Icons';

type Variant = 'primary' | 'tonal' | 'secondary' | 'ghost' | 'danger';

export function Button({
  variant = 'primary',
  loading,
  block,
  small,
  large,
  className,
  children,
  disabled,
  type = 'button',
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; loading?: boolean; block?: boolean; small?: boolean; large?: boolean }) {
  const cls = ['btn', variant !== 'primary' ? variant : '', block ? 'block' : '', small ? 'sm' : '', large ? 'lg' : '', loading ? 'loading' : '', className ?? '']
    .filter(Boolean)
    .join(' ');
  return (
    <button type={type} className={cls} disabled={disabled || loading} aria-busy={loading || undefined} {...rest}>
      <span className="btn-label">{children}</span>
      {loading ? <span className="spin btn-spin" /> : null}
    </button>
  );
}

export function Field({ label, hint, error, optional, children }: { label: string; hint?: string; error?: string; optional?: string; children: ReactNode }) {
  return (
    <label className="field">
      <span className="label">
        {label} {optional ? <em>({optional})</em> : null}
      </span>
      {children}
      {hint && !error ? <span className="hint">{hint}</span> : null}
      {error ? <span className="error">{error}</span> : null}
    </label>
  );
}

export function Check({ label, checked, onChange, disabled }: { label: ReactNode; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <label className="check">
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span>{label}</span>
    </label>
  );
}

export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label?: string }) {
  return (
    <div className="field">
      {label ? <span className="label">{label}</span> : null}
      <div className="seg" role="tablist">
        {options.map((o) => (
          <button key={o.value} type="button" role="tab" aria-selected={o.value === value} className={o.value === value ? 'active' : ''} onClick={() => onChange(o.value)}>
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Text-and-colour status pill; `primary` is the info/level tone. */
export function Chip({ tone, children }: { tone?: 'ok' | 'warn' | 'danger' | 'primary'; children: ReactNode }) {
  return <span className={`pill ${tone ?? ''}`}>{children}</span>;
}

export function Banner({ tone = 'info', children }: { tone?: 'info' | 'error' | 'ok'; children: ReactNode }) {
  return (
    <div className={`banner ${tone}`} role={tone === 'error' ? 'alert' : 'status'}>
      {children}
    </div>
  );
}

export function Spinner() {
  return <div className="spin" aria-label="loading" />;
}

export function Empty({ icon, children, action }: { icon?: ReactNode; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="empty">
      {icon}
      <div>{children}</div>
      {action}
    </div>
  );
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={`card ${className ?? ''}`}>{children}</section>;
}

/** Thin progress bar for confirmed / capacity. */
export function Meter({ value, max }: { value: number; max: number }) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <div className={`meter ${value >= max ? 'full' : ''}`} role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={max}>
      <div className="bar">
        <span style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function Skeleton({ w, h, round }: { w?: string | number; h?: string | number; round?: boolean }) {
  return <div className="skeleton" style={{ width: w ?? '100%', height: h ?? 16, borderRadius: round ? 999 : undefined }} />;
}

export function SkeletonCard() {
  return (
    <div className="event-card" aria-hidden>
      <div className="skeleton" style={{ width: 56, height: 64 }} />
      <div className="event-main">
        <Skeleton w="70%" h={22} />
        <Skeleton w="50%" h={16} />
        <Skeleton w="40%" h={16} />
        <Skeleton h={6} round />
      </div>
    </div>
  );
}

export function SkeletonHero() {
  return (
    <div className="card hero" aria-hidden>
      <Skeleton w="80%" h={36} />
      <Skeleton w="55%" h={18} />
      <Skeleton w="65%" h={18} />
      <Skeleton h={6} round />
      <Skeleton w="45%" h={18} />
    </div>
  );
}

/** Collapsible form section (advanced options). */
export function Collapsible({ title, open, onToggle, children }: { title: string; open: boolean; onToggle: () => void; children: ReactNode }) {
  return (
    <section className="card">
      <button type="button" className={`section-toggle ${open ? 'open' : ''}`} onClick={onToggle} aria-expanded={open}>
        <span>{title}</span>
        <IconChevronDown />
      </button>
      {open ? <div className="stack">{children}</div> : null}
    </section>
  );
}
