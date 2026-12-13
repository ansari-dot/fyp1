/**
 * Shared admin UI primitives. Every page builds on these so spacing,
 * typography and states stay consistent.
 */
import { ButtonHTMLAttributes, ReactNode, useState } from 'react';
import { AlertCircle, ChevronLeft, ChevronRight, Inbox, Loader2, Search } from 'lucide-react';
import { Link } from 'wouter';

const cx = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(' ');

/* ── Buttons ───────────────────────────────────────────────────────────── */

type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost' | 'success';
type ButtonSize = 'sm' | 'md';

const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-accent text-accent-foreground hover:bg-accent/90 border border-accent',
  secondary: 'bg-surface text-primary border border-border hover:bg-subtle',
  danger: 'bg-red-600 text-white border border-red-600 hover:bg-red-700',
  success: 'bg-emerald-600 text-white border border-emerald-600 hover:bg-emerald-700',
  ghost: 'text-muted-foreground hover:text-primary hover:bg-muted border border-transparent',
};

const BUTTON_SIZES: Record<ButtonSize, string> = {
  sm: 'h-8 px-3 text-xs gap-1.5',
  md: 'h-9 px-4 text-sm gap-2',
};

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  icon?: ReactNode;
}

export function Button({
  variant = 'secondary',
  size = 'md',
  loading = false,
  icon,
  className,
  children,
  disabled,
  type = 'button',
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={cx(
        'inline-flex items-center justify-center rounded-lg font-medium whitespace-nowrap transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed',
        BUTTON_VARIANTS[variant],
        BUTTON_SIZES[size],
        className
      )}
      {...rest}
    >
      {loading ? <Loader2 size={size === 'sm' ? 13 : 15} className="animate-spin" /> : icon}
      {children}
    </button>
  );
}

/** Square icon-only button for table row actions. Always pass a label. */
export function IconButton({
  label,
  tone = 'neutral',
  className,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string; tone?: 'neutral' | 'danger' | 'success' }) {
  const tones = {
    neutral: 'text-muted-foreground hover:text-primary hover:bg-muted',
    danger: 'text-red-600 hover:bg-red-50',
    success: 'text-emerald-700 hover:bg-emerald-50',
  };
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cx(
        'inline-flex items-center justify-center w-8 h-8 rounded-lg transition-colors cursor-pointer disabled:opacity-50',
        tones[tone],
        className
      )}
      {...rest}
    >
      {children}
    </button>
  );
}

/* ── Badges ────────────────────────────────────────────────────────────── */

export type BadgeTone = 'neutral' | 'success' | 'warning' | 'danger' | 'info' | 'accent';

const BADGE_TONES: Record<BadgeTone, string> = {
  neutral: 'bg-muted text-muted-foreground ring-border',
  success: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  warning: 'bg-amber-50 text-amber-800 ring-amber-200',
  danger: 'bg-red-50 text-red-700 ring-red-200',
  info: 'bg-sky-50 text-sky-700 ring-sky-200',
  accent: 'bg-accent-soft text-accent ring-accent/20',
};

export function Badge({
  tone = 'neutral',
  children,
  icon,
}: {
  tone?: BadgeTone;
  children: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium ring-1 ring-inset whitespace-nowrap capitalize',
        BADGE_TONES[tone]
      )}
    >
      {icon}
      {children}
    </span>
  );
}

/* ── Stat card ─────────────────────────────────────────────────────────── */

interface StatCardProps {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  icon?: ReactNode;
  href?: string;
  loading?: boolean;
}

export function StatCard({ label, value, hint, icon, href, loading }: StatCardProps) {
  const body = (
    <div
      className={cx(
        'h-full bg-surface rounded-xl border border-border p-5 transition-colors',
        href && 'hover:border-accent/40 cursor-pointer'
      )}
    >
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-medium text-muted-foreground">{label}</p>
        {icon && <span className="text-muted-foreground/70">{icon}</span>}
      </div>
      <p className="mt-2 text-2xl font-semibold text-primary tabular-nums">
        {loading ? <span className="inline-block h-7 w-16 rounded bg-muted animate-pulse align-middle" /> : value}
      </p>
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
  return href ? (
    <Link href={href} className="block h-full rounded-xl">
      {body}
    </Link>
  ) : (
    body
  );
}

/* ── Toolbar controls ──────────────────────────────────────────────────── */

export function SearchInput({
  value,
  onChange,
  placeholder,
  label,
  className,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  label: string;
  className?: string;
}) {
  return (
    <div className={cx('relative', className)}>
      <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
      <input
        type="search"
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full h-9 pl-9 pr-3 rounded-lg bg-input border border-border text-sm placeholder:text-muted-foreground/70 focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent"
      />
    </div>
  );
}

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
  count?: number;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: SegmentOption<T>[];
  value: T;
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div role="tablist" aria-label={label} className="inline-flex flex-wrap gap-1 p-1 rounded-lg bg-muted">
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(opt.value)}
            className={cx(
              'h-7 px-3 rounded-md text-sm font-medium transition-colors cursor-pointer inline-flex items-center gap-1.5',
              active ? 'bg-surface text-primary shadow-sm' : 'text-muted-foreground hover:text-primary'
            )}
          >
            {opt.label}
            {opt.count !== undefined && (
              <span className={cx('text-xs tabular-nums', active ? 'text-muted-foreground' : 'text-muted-foreground/70')}>
                {opt.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/** Row above a table or grid: filters on the left, actions on the right. */
export function Toolbar({ children, actions }: { children?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center flex-1 min-w-0">{children}</div>
      {actions && <div className="flex items-center gap-2 shrink-0">{actions}</div>}
    </div>
  );
}

/* ── States ────────────────────────────────────────────────────────────── */

export function LoadingState({ label = 'Loading…' }: { label?: string }) {
  return (
    <div role="status" className="py-16 flex flex-col items-center justify-center gap-2 text-muted-foreground">
      <Loader2 size={22} className="animate-spin" />
      <span className="text-sm">{label}</span>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
  icon,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <div className="py-14 px-6 flex flex-col items-center text-center">
      <div className="w-10 h-10 rounded-full bg-muted text-muted-foreground flex items-center justify-center mb-3">
        {icon || <Inbox size={18} />}
      </div>
      <p className="text-sm font-semibold text-primary">{title}</p>
      {description && <p className="text-sm text-muted-foreground mt-1 max-w-sm">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="py-14 px-6 flex flex-col items-center text-center">
      <div className="w-10 h-10 rounded-full bg-red-50 text-red-600 flex items-center justify-center mb-3">
        <AlertCircle size={18} />
      </div>
      <p className="text-sm font-semibold text-primary">Something went wrong</p>
      <p className="text-sm text-muted-foreground mt-1 max-w-sm">{message}</p>
      {onRetry && (
        <Button size="sm" className="mt-4" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}

export function Alert({ children, onDismiss }: { children: ReactNode; onDismiss?: () => void }) {
  return (
    <div role="alert" className="flex items-start gap-2.5 p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800">
      <AlertCircle size={16} className="mt-0.5 shrink-0" />
      <div className="flex-1">{children}</div>
      {onDismiss && (
        <button type="button" onClick={onDismiss} className="text-red-700 hover:text-red-900 text-xs font-medium cursor-pointer">
          Dismiss
        </button>
      )}
    </div>
  );
}

/* ── Tables ────────────────────────────────────────────────────────────── */

export function Table({ children, minWidth = 720 }: { children: ReactNode; minWidth?: number }) {
  return (
    <div className="relative overflow-x-auto">
      <table className="w-full text-sm text-left" style={{ minWidth }}>
        {children}
      </table>
    </div>
  );
}

export function Th({
  children,
  align = 'left',
  className,
}: {
  children?: ReactNode;
  align?: 'left' | 'right' | 'center';
  className?: string;
}) {
  return (
    <th
      scope="col"
      className={cx(
        'px-4 first:pl-5 last:pr-5 h-10 bg-subtle border-b border-border text-xs font-medium text-muted-foreground whitespace-nowrap',
        align === 'right' && 'text-right',
        align === 'center' && 'text-center',
        className
      )}
    >
      {children}
    </th>
  );
}

export function Td({
  children,
  align = 'left',
  className,
}: {
  children?: ReactNode;
  align?: 'left' | 'right' | 'center';
  className?: string;
}) {
  return (
    <td
      className={cx(
        'px-4 first:pl-5 last:pr-5 py-3 align-middle',
        align === 'right' && 'text-right',
        align === 'center' && 'text-center',
        className
      )}
    >
      {children}
    </td>
  );
}

export const rowClass = 'border-b border-border last:border-0 hover:bg-subtle/80 transition-colors';

/** Avatar / thumbnail + two lines of text, used in the first column of tables. */
export function EntityCell({
  image,
  title,
  subtitle,
  rounded = 'full',
}: {
  image?: string | null;
  title: ReactNode;
  subtitle?: ReactNode;
  rounded?: 'full' | 'md';
}) {
  const [imgError, setImgError] = useState(false);
  const apiOrigin = (import.meta.env.VITE_API_URL || 'http://localhost:4000/api/v1').replace(/\/api\/v1\/?$/, '');
  const normalized = image && image.startsWith('uploads/') ? `/${image}` : image;
  const src = normalized && normalized.startsWith('/uploads/') ? `${apiOrigin}${normalized}` : normalized;
  const svgFallback =
    'data:image/svg+xml;utf8,' +
    encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 40 40"><rect width="40" height="40" rx="8" fill="#E8EFE9"/><path d="M13 26l5-6 4 5 3-4 5 5H13z" fill="#2E4D3A" opacity="0.55"/><circle cx="15" cy="14" r="2.5" fill="#2E4D3A" opacity="0.55"/></svg>`
    );

  return (
    <div className="flex items-center gap-3 min-w-0">
      <img
        src={src && !imgError ? src : svgFallback}
        alt=""
        onError={() => setImgError(true)}
        className={cx('w-9 h-9 object-cover shrink-0 bg-muted', rounded === 'full' ? 'rounded-full' : 'rounded-lg')}
      />
      <div className="min-w-0">
        <p className="font-medium text-primary truncate">{title}</p>
        {subtitle && <p className="text-xs text-muted-foreground truncate">{subtitle}</p>}
      </div>
    </div>
  );
}

/* ── Pagination ────────────────────────────────────────────────────────── */

export function Pagination({
  page,
  totalPages,
  totalItems,
  pageSize,
  shown,
  onPage,
}: {
  page: number;
  totalPages: number;
  totalItems: number;
  pageSize: number;
  shown: number;
  onPage: (p: number) => void;
}) {
  const from = shown === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = shown === 0 ? 0 : from + shown - 1;

  // Compact page list: first, last, current ±1, with gaps.
  const pages: (number | 'gap')[] = [];
  for (let p = 1; p <= totalPages; p++) {
    if (p === 1 || p === totalPages || Math.abs(p - page) <= 1) pages.push(p);
    else if (pages[pages.length - 1] !== 'gap') pages.push('gap');
  }

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between px-5 py-3 border-t border-border text-sm text-muted-foreground">
      <span className="tabular-nums">
        Showing {from}–{to} of {totalItems}
      </span>
      {totalPages > 1 && (
        <nav aria-label="Pagination" className="flex items-center gap-1">
          <IconButton label="Previous page" disabled={page <= 1} onClick={() => onPage(page - 1)}>
            <ChevronLeft size={15} />
          </IconButton>
          {pages.map((p, i) =>
            p === 'gap' ? (
              <span key={`gap-${i}`} className="px-1">
                …
              </span>
            ) : (
              <button
                key={p}
                type="button"
                aria-current={p === page ? 'page' : undefined}
                onClick={() => onPage(p)}
                className={cx(
                  'min-w-8 h-8 px-2 rounded-lg text-sm tabular-nums cursor-pointer transition-colors',
                  p === page ? 'bg-accent text-accent-foreground font-medium' : 'hover:bg-muted text-primary'
                )}
              >
                {p}
              </button>
            )
          )}
          <IconButton label="Next page" disabled={page >= totalPages} onClick={() => onPage(page + 1)}>
            <ChevronRight size={15} />
          </IconButton>
        </nav>
      )}
    </div>
  );
}

/* ── Forms ─────────────────────────────────────────────────────────────── */

export const inputClass =
  'w-full h-9 px-3 rounded-lg bg-input border border-border text-sm placeholder:text-muted-foreground/70 focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent disabled:opacity-60';

export const textareaClass =
  'w-full px-3 py-2 rounded-lg bg-input border border-border text-sm placeholder:text-muted-foreground/70 focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent resize-none disabled:opacity-60';

export function Field({
  label,
  htmlFor,
  hint,
  optional,
  required,
  children,
}: {
  label: string;
  htmlFor?: string;
  hint?: ReactNode;
  optional?: boolean;
  required?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={htmlFor} className="block text-sm font-medium text-primary">
        {label}
        {required && <span className="text-red-600"> *</span>}
        {optional && <span className="font-normal text-muted-foreground"> (optional)</span>}
      </label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

/** Accessible on/off switch backed by a checkbox. */
export function Switch({
  checked,
  onChange,
  disabled,
  label,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
  label: string;
}) {
  return (
    <label className="relative inline-flex items-center cursor-pointer">
      <input
        type="checkbox"
        aria-label={label}
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="sr-only peer"
      />
      <span className="w-9 h-5 rounded-full bg-border transition-colors peer-checked:bg-accent peer-focus-visible:ring-2 peer-focus-visible:ring-accent/40 after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:w-4 after:h-4 after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:after:translate-x-4" />
    </label>
  );
}
