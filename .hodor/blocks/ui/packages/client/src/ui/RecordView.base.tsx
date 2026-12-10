// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { ReactNode } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router';
import { cn } from '../lib/utils.js';
import { useAdminContentWidth } from './AdminShell.js';

export interface RecordViewProps {
  /** Where the back link goes and what it says — the list this record belongs to. */
  backTo: string;
  backLabel: string;
  title: ReactNode;
  /** Small things beside the title: the id chip, a status badge. */
  titleExtras?: ReactNode;
  /** The line under the title — the audit strip, typically. */
  subtitle?: ReactNode;
  /** Primary controls (Edit, Duplicate). Keep rare, consequential actions out of here. */
  actions?: ReactNode;
  tabs?: ReactNode;
  /** Something that must be seen before anything else — a historical-version banner. */
  banner?: ReactNode;
  children: ReactNode;
}

export function RecordViewBase({
  backTo,
  backLabel,
  title,
  titleExtras,
  subtitle,
  actions,
  tabs,
  banner,
  children,
}: RecordViewProps) {
  // A record view is a dense two-column page — it takes the shell's full
  // width, as the list screens do.
  useAdminContentWidth('full');
  return (
    <section className="flex flex-col gap-6">
      {banner}
      <div className="flex flex-col gap-3">
        <Link
          to={backTo}
          className="inline-flex w-fit items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" />
          {backLabel}
        </Link>
        <div className="flex items-start justify-between gap-4">
          <div className="flex min-w-0 flex-col gap-2.5">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
              {titleExtras}
            </div>
            {subtitle}
          </div>
          {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
        </div>
      </div>
      {tabs}
      {children}
    </section>
  );
}

export interface TabItem {
  key: string;
  label: string;
  badge?: number | string;
}

export function Tabs({
  items,
  active,
  onChange,
}: {
  items: TabItem[];
  active: string;
  onChange: (key: string) => void;
}) {
  return (
    <div role="tablist" className="flex items-end gap-1 border-b border-border">
      {items.map((tab) => {
        const selected = tab.key === active;
        return (
          <button
            key={tab.key}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => onChange(tab.key)}
            className={cn(
              '-mb-px inline-flex items-center gap-2 border-b-2 px-3.5 pb-2.5 pt-2 text-sm transition-colors',
              selected
                ? 'border-primary font-semibold text-primary'
                : 'border-transparent font-medium text-muted-foreground hover:text-foreground',
            )}
          >
            {tab.label}
            {tab.badge !== undefined && tab.badge !== 0 && tab.badge !== '' ? (
              <span
                className={cn(
                  'rounded-full px-1.5 text-[11.5px] font-semibold',
                  selected ? 'bg-primary/15 text-primary' : 'bg-accent text-muted-foreground',
                )}
              >
                {tab.badge}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

/** A card with an uppercase heading — one topic of the record. */
export function Section({
  title,
  aside,
  className,
  children,
}: {
  title: string;
  aside?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        'flex flex-col gap-4 rounded-lg border border-border bg-card px-6 pb-6 pt-5',
        className,
      )}
    >
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
          {title}
        </h2>
        {aside}
      </div>
      {children}
    </div>
  );
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return (
    <h3 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
      {children}
    </h3>
  );
}

export function ViewFieldGrid({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return <dl className={cn('grid gap-x-6 gap-y-4 sm:grid-cols-2', className)}>{children}</dl>;
}

export function ViewField({
  label,
  mono = false,
  children,
}: {
  label: string;
  /** Identifiers and keys — anything a human copies rather than reads. */
  mono?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="text-sm font-medium text-muted-foreground">{label}</dt>
      <dd className={cn('text-sm', mono && 'break-all font-mono text-[13px]')}>{children}</dd>
    </div>
  );
}

export function Empty({ children = 'Not set' }: { children?: ReactNode }) {
  return <span className="italic text-muted-foreground">{children}</span>;
}

export type PillTone = 'success' | 'muted' | 'warning' | 'destructive' | 'primary';

const PILL: Record<PillTone, string> = {
  success: 'bg-success/15 text-success',
  muted: 'bg-accent text-muted-foreground',
  warning: 'bg-warning/15 text-warning',
  destructive: 'bg-destructive/12 text-destructive',
  primary: 'bg-primary/12 text-primary',
};

export function Pill({
  tone,
  children,
  className,
}: {
  tone: PillTone;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold',
        PILL[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

/** A yes/no line — "In use: Yes". */
export function StatusRow({ label, value }: { label: string; value: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-sm">{label}</span>
      <Pill tone={value ? 'success' : 'muted'}>{value ? 'Yes' : 'No'}</Pill>
    </div>
  );
}

export function IdChip({ children }: { children: ReactNode }) {
  return (
    <span className="rounded-sm bg-accent px-2 py-0.5 font-mono text-[13px] text-muted-foreground">
      {children}
    </span>
  );
}

export function formatWhen(value: Date | string | null | undefined): string {
  if (!value) return '';
  const date = typeof value === 'string' ? new Date(value) : value;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
