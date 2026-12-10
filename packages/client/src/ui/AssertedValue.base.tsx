// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { Bot, Cog, Database, UserRound } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from '../components/ui/button.js';
import { Popover } from '../form/Popover.js';
import { cn } from '../lib/utils.js';
import { Empty, formatWhen, Pill, ViewField } from './RecordView.js';

// A value shown together with its CLAIMS (hodor assertion-provenance): who says
// it is this, how they know, how sure, what it came from — and what else has
// been proposed. The row's own column is still the value; this is the reason
// for it, one hover away.
//
// The types below are STRUCTURAL on purpose. They are @hodor/core/assertion's
// `Claim` and `FieldResolution` shapes, spelled out here so the ui block does
// not need core 3.29 for the apps that never assert anything. Resolve with
// core's `resolveClaims(claims)[field]` and pass the result straight in.

export type AsserterKind = 'user' | 'rule' | 'agent' | 'source';

export interface ClaimLike {
  id: number;
  field: string;
  value: unknown;
  assertedBy: { kind: AsserterKind; id: number };
  basis: 'asserted' | 'inferred' | 'suggested';
  status: 'active' | 'absorbed' | 'contested' | 'rejected' | 'retired' | 'superseded';
  evidence: {
    note?: string | undefined;
    url?: string | undefined;
    snapshot?: string | undefined;
    [key: string]: unknown;
  } | null;
  confidence: number | null;
  derivedFrom: Array<{ kind: string; id: number }>;
  runId: number | null;
  createdAt: Date | string;
}

export interface ResolutionLike {
  live: ClaimLike | null;
  pending: ClaimLike[];
  overruled: ClaimLike[];
  contested: boolean;
  history: ClaimLike[];
}

/** How the surrounding screen names things and acts on them — all optional. */
export interface ProvenanceHandlers {
  /** Who an asserter is, in words. Defaults to "Rule #3". */
  describeAsserter?: (by: ClaimLike['assertedBy']) => ReactNode;
  /** A claim's value, rendered. Defaults to its text or JSON. */
  renderValue?: (value: unknown) => ReactNode;
  /** Accept a suggestion. Omit to show suggestions without actions. */
  onPromote?: (claim: ClaimLike) => unknown;
  /** Dismiss a suggestion. */
  onReject?: (claim: ClaimLike) => unknown;
  /** Where a run's detail lives — the observability block's `/runs/:id`. */
  runHref?: (runId: number) => string;
  /** A settle in flight: the actions disable. */
  busy?: boolean;
}

const KIND_ICON = { user: UserRound, rule: Cog, agent: Bot, source: Database } as const;
const KIND_WORD = { user: 'Person', rule: 'Rule', agent: 'Agent', source: 'Source' } as const;

export const defaultDescribeAsserter = (by: ClaimLike['assertedBy']) =>
  `${KIND_WORD[by.kind]} #${by.id}`;

export function defaultRenderValue(value: unknown): ReactNode {
  if (value === null || value === undefined || value === '') return <Empty />;
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  return <code className="font-mono text-[12px]">{JSON.stringify(value)}</code>;
}

const percent = (confidence: number) => `${Math.round(confidence * 100)}%`;

function AsserterIcon({ kind, className }: { kind: AsserterKind; className?: string }) {
  const Icon = KIND_ICON[kind];
  return <Icon aria-hidden className={cn('size-3.5', className)} />;
}

function ClaimDetail({ claim, handlers }: { claim: ClaimLike; handlers: ProvenanceHandlers }) {
  const describe = handlers.describeAsserter ?? defaultDescribeAsserter;
  const { note, url, snapshot } = claim.evidence ?? {};
  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center gap-1.5">
        <AsserterIcon kind={claim.assertedBy.kind} />
        <span className="font-semibold">{describe(claim.assertedBy)}</span>
        <span className="text-muted-foreground">
          {claim.basis}
          {claim.status !== 'active' ? ` · ${claim.status}` : ''}
          {claim.confidence !== null ? ` · ${percent(claim.confidence)}` : ''}
        </span>
      </div>
      {note ? <p className="text-muted-foreground">{note}</p> : null}
      {url ? (
        <a
          className="text-primary underline-offset-2 hover:underline"
          href={url}
          rel="noreferrer"
          target="_blank"
        >
          {url}
        </a>
      ) : null}
      {snapshot ? (
        <p className="font-mono text-[11.5px] text-muted-foreground">measured against {snapshot}</p>
      ) : null}
      {claim.derivedFrom.length > 0 ? (
        <p className="text-muted-foreground">
          from {claim.derivedFrom.map((origin) => `${origin.kind} #${origin.id}`).join(', ')}
        </p>
      ) : null}
      {claim.runId !== null ? (
        handlers.runHref ? (
          <a
            className="text-primary underline-offset-2 hover:underline"
            href={handlers.runHref(claim.runId)}
          >
            Run #{claim.runId}
          </a>
        ) : (
          <p className="text-muted-foreground">Run #{claim.runId}</p>
        )
      ) : null}
      <p className="text-[11px] text-muted-foreground">{formatWhen(claim.createdAt)}</p>
    </div>
  );
}

function SuggestionRow({ claim, handlers }: { claim: ClaimLike; handlers: ProvenanceHandlers }) {
  const render = handlers.renderValue ?? defaultRenderValue;
  return (
    <li className="flex flex-col gap-1.5 border-t border-border pt-2 first:border-t-0 first:pt-0">
      <div className="text-[13px] text-foreground">{render(claim.value)}</div>
      <ClaimDetail claim={claim} handlers={handlers} />
      {handlers.onPromote || handlers.onReject ? (
        <div className="flex gap-2">
          {handlers.onPromote ? (
            <Button size="sm" disabled={handlers.busy} onClick={() => handlers.onPromote?.(claim)}>
              Use this
            </Button>
          ) : null}
          {handlers.onReject ? (
            <Button
              size="sm"
              variant="outline"
              disabled={handlers.busy}
              onClick={() => handlers.onReject?.(claim)}
            >
              Dismiss
            </Button>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}

export interface AssertedValueProps extends ProvenanceHandlers {
  /** The value as the screen shows it — the row's own column. */
  children: ReactNode;
  /** This field's claims, resolved (core's `resolveClaims(claims)[field]`). None → just the value. */
  resolution?: ResolutionLike | undefined;
  /** The record's full claim history (a Provenance tab, say). */
  historyHref?: string;
  className?: string;
}

/**
 * The value, and — when it has claims — a quiet row of indicators: where the
 * live value came from, its basis, its confidence when the producer had one,
 * how many suggestions wait, and a warning when something is contested. Hover
 * or focus the indicators for everything else, and to act on a suggestion.
 */
export function AssertedValueBase({
  children,
  resolution,
  historyHref,
  className,
  ...handlers
}: AssertedValueProps) {
  const hasAny =
    resolution !== undefined &&
    (resolution.live !== null || resolution.pending.length > 0 || resolution.overruled.length > 0);
  if (!hasAny) return <span className={className}>{children}</span>;
  const { live, pending, overruled, contested } = resolution;
  const describe = handlers.describeAsserter ?? defaultDescribeAsserter;
  const render = handlers.renderValue ?? defaultRenderValue;

  const card = (
    <div className="flex w-[min(22rem,80vw)] flex-col gap-3">
      {live ? (
        <section className="flex flex-col gap-1">
          <h4 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
            Current value
          </h4>
          <ClaimDetail claim={live} handlers={handlers} />
        </section>
      ) : null}
      {pending.length > 0 ? (
        <section className="flex flex-col gap-1">
          <h4 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
            {pending.length === 1 ? 'Suggestion' : `${pending.length} suggestions`}
          </h4>
          <ul className="flex flex-col gap-2">
            {pending.map((claim) => (
              <SuggestionRow key={claim.id} claim={claim} handlers={handlers} />
            ))}
          </ul>
        </section>
      ) : null}
      {overruled.length > 0 ? (
        <section className="flex flex-col gap-1">
          <h4 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
            Also claimed
          </h4>
          <ul className="flex flex-col gap-1">
            {overruled.map((claim) => (
              <li key={claim.id} className="flex flex-wrap items-center gap-1.5">
                <span className="text-foreground">{render(claim.value)}</span>
                <span className="text-muted-foreground">— {describe(claim.assertedBy)}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {historyHref ? (
        <a className="text-primary underline-offset-2 hover:underline" href={historyHref}>
          Full history
        </a>
      ) : null}
    </div>
  );

  return (
    <span className={cn('inline-flex flex-wrap items-center gap-2', className)}>
      <span>{children}</span>
      <Popover content={card} role="dialog" side="bottom" align="start">
        <button
          type="button"
          aria-label={`Where this value came from${pending.length > 0 ? ` — ${pending.length} waiting` : ''}`}
          className="inline-flex items-center gap-1 rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]"
        >
          {live ? (
            <Pill tone="muted">
              <AsserterIcon kind={live.assertedBy.kind} />
              {live.basis === 'inferred'
                ? 'inferred'
                : KIND_WORD[live.assertedBy.kind].toLowerCase()}
              {live.confidence !== null ? ` · ${percent(live.confidence)}` : ''}
            </Pill>
          ) : null}
          {pending.length > 0 ? (
            <Pill tone="primary">
              {pending.length === 1 ? '1 suggestion' : `${pending.length} suggestions`}
            </Pill>
          ) : null}
          {contested ? <Pill tone="warning">contested</Pill> : null}
        </button>
      </Popover>
    </span>
  );
}

export interface AssertedViewFieldProps extends Omit<AssertedValueProps, 'className'> {
  label: string;
  mono?: boolean;
}

/** `ViewField`, with the value shown alongside its claims. A drop-in for claimable fields. */
export function AssertedViewFieldBase({ label, mono, children, ...rest }: AssertedViewFieldProps) {
  return (
    <ViewField label={label} mono={mono ?? false}>
      <AssertedValueBase {...rest}>{children}</AssertedValueBase>
    </ViewField>
  );
}

export interface SuggestionChipProps
  extends Pick<ProvenanceHandlers, 'describeAsserter' | 'renderValue'> {
  /** The newest pending suggestion for the field (resolution.pending[0]). */
  suggestion: ClaimLike;
  /** Put the suggested value into the field. Saving the form is what accepts it. */
  onUse: (value: unknown) => void;
}

/**
 * Beside a form field with a pending suggestion: the suggested value, who
 * suggested it and how sure, and a button that fills the field with it.
 * Using it does not settle the claim — saving does, so a person can still
 * edit the value before it counts.
 */
export function SuggestionChipBase({
  suggestion,
  onUse,
  describeAsserter,
  renderValue,
}: SuggestionChipProps) {
  const describe = describeAsserter ?? defaultDescribeAsserter;
  const render = renderValue ?? defaultRenderValue;
  return (
    <span className="inline-flex max-w-full flex-wrap items-center gap-2 rounded-md border border-dashed border-primary/40 bg-primary/5 px-2 py-1 text-xs">
      <AsserterIcon kind={suggestion.assertedBy.kind} className="text-primary" />
      <span className="text-muted-foreground">
        {describe(suggestion.assertedBy)} suggests
        {suggestion.confidence !== null ? ` (${percent(suggestion.confidence)})` : ''}
      </span>
      <span className="min-w-0 truncate font-medium text-foreground">
        {render(suggestion.value)}
      </span>
      <Button
        type="button"
        size="sm"
        variant="outline"
        className="h-6 px-2"
        onClick={() => onUse(suggestion.value)}
      >
        Use
      </Button>
    </span>
  );
}
