// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { useMemo, useState } from 'react';
import { Button } from '../components/ui/button.js';
import {
  type ClaimLike,
  type ProvenanceHandlers,
  defaultDescribeAsserter,
  defaultRenderValue,
} from './AssertedValue.js';
import { Empty, formatWhen, Pill, type PillTone } from './RecordView.js';

// Every claim on one record, grouped by field — the content of a record view's
// Provenance tab (hodor assertion-provenance). Where AssertedValue is the
// glance, this is the ledger: what each party said about each field, when,
// and what became of it.

type Filter = 'all' | 'pending' | 'in-force' | 'history';

const FILTERS: Array<{ value: Filter; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'pending', label: 'Waiting' },
  { value: 'in-force', label: 'In force' },
  { value: 'history', label: 'History' },
];

const pendingOf = (c: ClaimLike) => c.basis === 'suggested' && c.status === 'active';
const inForce = (c: ClaimLike) =>
  c.basis !== 'suggested' && (c.status === 'active' || c.status === 'contested');

const STATUS_TONE: Record<ClaimLike['status'], PillTone> = {
  active: 'success',
  contested: 'warning',
  absorbed: 'muted',
  rejected: 'destructive',
  retired: 'muted',
  superseded: 'muted',
};

export interface ProvenancePanelProps extends ProvenanceHandlers {
  claims: ClaimLike[];
  /** A field's label. Defaults to the field key. */
  fieldLabel?: (field: string) => string;
}

export function ProvenancePanelBase({ claims, fieldLabel, ...handlers }: ProvenancePanelProps) {
  const [filter, setFilter] = useState<Filter>('all');
  const describe = handlers.describeAsserter ?? defaultDescribeAsserter;
  const render = handlers.renderValue ?? defaultRenderValue;
  const label = fieldLabel ?? ((field: string) => field);

  const byField = useMemo(() => {
    const keep = (c: ClaimLike) =>
      filter === 'all' ||
      (filter === 'pending' && pendingOf(c)) ||
      (filter === 'in-force' && inForce(c)) ||
      (filter === 'history' && !pendingOf(c) && !inForce(c));
    const groups = new Map<string, ClaimLike[]>();
    for (const claim of claims.filter(keep)) {
      groups.set(claim.field, [...(groups.get(claim.field) ?? []), claim]);
    }
    return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [claims, filter]);

  return (
    <div className="flex flex-col gap-4">
      <fieldset className="m-0 flex flex-wrap gap-1.5 border-0 p-0">
        <legend className="sr-only">Show claims</legend>
        {FILTERS.map((option) => (
          <Button
            key={option.value}
            size="sm"
            variant={filter === option.value ? 'default' : 'outline'}
            aria-pressed={filter === option.value}
            onClick={() => setFilter(option.value)}
          >
            {option.label}
          </Button>
        ))}
      </fieldset>
      {byField.length === 0 ? (
        <Empty>
          {claims.length === 0 ? 'Nothing has been claimed about this record.' : 'No claims match.'}
        </Empty>
      ) : (
        byField.map(([field, list]) => (
          <section key={field} className="flex flex-col gap-2">
            <h3 className="text-sm font-semibold">{label(field)}</h3>
            <ul className="flex flex-col divide-y divide-border rounded-md border border-border">
              {list.map((claim) => (
                <li
                  key={claim.id}
                  className="flex flex-col gap-1.5 px-3 py-2 text-sm sm:flex-row sm:items-start sm:justify-between"
                >
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <div className="min-w-0 break-words">{render(claim.value)}</div>
                    <div className="text-xs text-muted-foreground">
                      {describe(claim.assertedBy)} · {claim.basis}
                      {claim.confidence !== null ? ` · ${Math.round(claim.confidence * 100)}%` : ''}{' '}
                      · {formatWhen(claim.createdAt)}
                      {claim.derivedFrom.length > 0
                        ? ` · from ${claim.derivedFrom.map((o) => `${o.kind} #${o.id}`).join(', ')}`
                        : ''}
                    </div>
                    {claim.evidence?.note ? (
                      <div className="text-xs text-muted-foreground">{claim.evidence.note}</div>
                    ) : null}
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <Pill tone={pendingOf(claim) ? 'primary' : STATUS_TONE[claim.status]}>
                      {pendingOf(claim) ? 'waiting' : claim.status}
                    </Pill>
                    {pendingOf(claim) && handlers.onPromote ? (
                      <Button
                        size="sm"
                        disabled={handlers.busy}
                        onClick={() => handlers.onPromote?.(claim)}
                      >
                        Use this
                      </Button>
                    ) : null}
                    {pendingOf(claim) && handlers.onReject ? (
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
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}
