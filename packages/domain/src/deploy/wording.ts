import type { StepResult } from './deployProvider.js';

// The words and names of a deployment. Pure.

/** Unique per deployment and sortable by time: "20261213105300-d12". */
export function releaseId(deployment_id: number, now = new Date()): string {
  const stamp = now.toISOString().replace(/[-:T]/g, '').slice(0, 14);
  return `${stamp}-d${deployment_id}`;
}

// PLACEHOLDER, not measured: how much of one step's output is kept in the record.
const KEPT_PER_STEP = 20_000;

/** The record of a run: each step, how it ended, and the end of what it printed. */
export function logOf(steps: readonly StepResult[]): string {
  return steps
    .map((step) => {
      const mark = step.skipped ? 'not run' : step.ok ? 'ok' : 'FAILED';
      const output =
        step.output.length > KEPT_PER_STEP
          ? `[the first ${step.output.length - KEPT_PER_STEP} characters are cut]\n${step.output.slice(-KEPT_PER_STEP)}`
          : step.output;
      return `== ${step.title}: ${mark}${output ? `\n${output}` : ''}`;
    })
    .join('\n\n');
}
