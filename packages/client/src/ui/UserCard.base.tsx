// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
//
// A person, where a record names one: created-by, updated-by, an owner
// (hodor .scratch/record-view/05). Presentational only — it takes plain data
// and fetches nothing, so it works in an app with no identity block at all.
// The identity block pairs it with `useUserCard` (UserChipById), and that is
// what AuditStrip's `renderUser` receives in generated views.
//
// The chip and the card share one file on purpose: the chip opens the card,
// and two base files would have to reach each other through owned files an
// app may have rewritten.
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Popover } from '../form/Popover.js';
import { cn } from '../lib/utils.js';

export interface UserCardPerson {
  /** The label. Identity has no name column, so for its users this is the email. */
  name: string;
  /** Shown under the name — omitted when absent or identical to the name. */
  email?: string | null;
  /** What an avatar IS belongs to the app; absent means initials. */
  avatarUrl?: string | null;
}

/**
 * Two letters for a person. An email label uses its local part, so
 * `ada.lovelace@example.com` reads as "AL", not "AD"; a single word gives its
 * first two letters; nothing gives "?".
 */
export function initialsOf(name: string): string {
  const local = name.includes('@') ? (name.split('@')[0] ?? '') : name;
  const parts = local.split(/[\s._-]+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return (parts[0] ?? '').slice(0, 2).toUpperCase();
  return `${parts[0]?.[0] ?? ''}${parts[1]?.[0] ?? ''}`.toUpperCase();
}

export function UserAvatarBase({
  person,
  size = 'md',
  className,
}: {
  person: UserCardPerson;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}) {
  const box = { sm: 'size-[18px] text-[8px]', md: 'size-9 text-sm', lg: 'size-14 text-lg' }[size];
  if (person.avatarUrl) {
    return (
      <img
        src={person.avatarUrl}
        alt=""
        className={cn('shrink-0 rounded-full object-cover', box, className)}
      />
    );
  }
  return (
    <span
      aria-hidden
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full bg-primary font-semibold text-primary-foreground',
        box,
        className,
      )}
    >
      {initialsOf(person.name)}
    </span>
  );
}

export interface UserCardProps {
  person: UserCardPerson;
  /** Where "Open" goes — the person's own screen, when the viewer may open it. */
  href?: string;
  /** Anything else the app knows about the person (a role, a tier). */
  meta?: ReactNode;
  className?: string;
}

export function UserCardBase({ person, href, meta, className }: UserCardProps) {
  const showEmail = person.email && person.email !== person.name;
  return (
    <div className={cn('flex w-72 max-w-full items-start gap-3', className)}>
      <UserAvatarBase person={person} size="lg" />
      <div className="min-w-0 flex-1 space-y-1">
        <p className="truncate font-medium text-foreground">{person.name}</p>
        {showEmail ? (
          <p className="truncate text-sm text-muted-foreground">{person.email}</p>
        ) : null}
        {meta ? <div className="text-sm text-muted-foreground">{meta}</div> : null}
        {href ? (
          <Link to={href} className="inline-block text-sm text-primary hover:underline">
            Open
          </Link>
        ) : null}
      </div>
    </div>
  );
}

export interface UserChipProps {
  /** Null while loading or when the person can't be found — the fallback shows. */
  person: UserCardPerson | null | undefined;
  /** The label when there is no person: "User #7", a raw id, "Unknown". */
  fallback: string;
  /** Passed to the card the chip opens. */
  href?: string;
  meta?: ReactNode;
  className?: string;
}

/**
 * A person inline: a small avatar and their label, opening the full card on
 * hover or focus. Without a person it is plain text — nothing to open, and
 * no avatar pretending to be someone.
 */
export function UserChipBase({ person, fallback, href, meta, className }: UserChipProps) {
  if (!person) {
    return <span className={cn('text-foreground', className)}>{fallback}</span>;
  }
  return (
    <Popover
      content={<UserCardBase person={person} href={href} meta={meta} />}
      role="dialog"
      side="bottom"
      align="start"
    >
      <button
        type="button"
        aria-label={person.name}
        className={cn(
          'inline-flex max-w-full items-center gap-1.5 rounded-full bg-accent py-0.5 pl-0.5 pr-2 align-middle text-sm text-accent-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]',
          className,
        )}
      >
        <UserAvatarBase person={person} size="sm" />
        <span className="truncate">{person.name}</span>
      </button>
    </Popover>
  );
}
