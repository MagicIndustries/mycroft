import type {
  AgentSession,
  NeedClass,
  NeedItem,
} from '@app/shared/agentSession/agentSession.schemas.js';
import type {
  ParkedItemStatus,
  ParkedItemTrigger,
} from '@app/shared/parkedItem/parkedItem.constants.js';

// The one queue of things that need the operator.
//
// Its rule, in full: a session is in it only when it is waiting on the
// operator (blocked on a permission, asked a question, or failed), and a
// parked note is in it only once its trigger has happened. It is ordered by
// class, then by how long each has waited. Nothing else puts anything in it,
// and nothing about the order is hidden.

const ORDER: Record<NeedClass, number> = { blocked: 0, waiting: 1, parked: 2 };

const REASON = {
  permission: 'Blocked until you allow something',
  approval: 'Blocked until you allow or deny this',
  question: 'Asked you a question',
  failure: 'Its last turn failed',
  session_idle: 'You parked this until the session went idle',
  next_day: 'You parked this for the next day',
  access: 'Asked for access it was not started with',
  work: 'Asked for work in another project that waits for your yes',
  proposal: 'Proposed a change to the instructions that waits for your yes',
  deploy: 'Asked for a deployment that waits for your yes',
} as const;

export interface ParkedNote {
  id: number;
  session_id: number;
  note: string;
  trigger: ParkedItemTrigger;
  status: ParkedItemStatus;
  dueAt: Date | null;
  createdAt: Date;
}

export interface AccessAsk {
  id: number;
  session_id: number;
  secret: string;
  reason: string;
  createdAt: Date;
}

export interface WorkAsk {
  id: number;
  session_id: number;
  project: string;
  title: string;
  createdAt: Date;
}

export interface ProposalAsk {
  id: number;
  session_id: number;
  name: string;
  note: string;
  createdAt: Date;
}

export interface DeployAsk {
  id: number;
  session_id: number;
  target: string;
  ref: string;
  reason: string | null;
  createdAt: Date;
}

export function buildNeeds(
  sessions: AgentSession[],
  parked: ParkedNote[],
  /** When the operator's day began: a next-day note made before it is due. */
  today: Date,
  /** Session id → the approval it is waiting on the console for. */
  approvals: ReadonlyMap<number, number> = new Map(),
  /** Requests for a secret that nobody has answered. */
  access: AccessAsk[] = [],
  /** Requests for work in another project that wait for the operator. */
  work: WorkAsk[] = [],
  /** Proposed changes to instruction parts that wait for the operator. */
  proposals: ProposalAsk[] = [],
  /** Deployments a session asked for that wait for the operator. */
  deploys: DeployAsk[] = [],
): NeedItem[] {
  const byId = new Map(sessions.map((s) => [s.id, s]));
  const needs: NeedItem[] = [];
  for (const session of sessions) {
    if (session.needs === 'nothing' || session.state === 'ended') continue;
    needs.push({
      key: `s${session.id}`,
      class: session.needs === 'permission' ? 'blocked' : 'waiting',
      session_id: session.id,
      title: session.title,
      reason: approvals.has(session.id) ? REASON.approval : REASON[session.needs],
      detail: session.needsNote,
      since: session.needsSince ?? session.updatedAt,
      parked_id: null,
      approval_id: approvals.get(session.id) ?? null,
      access_id: null,
      work_id: null,
      proposal_id: null,
      deploy_id: null,
    });
  }
  for (const item of parked) {
    if (item.status === 'done') continue;
    const due = item.status === 'due' || (item.trigger === 'next_day' && item.createdAt < today);
    const session = byId.get(item.session_id);
    if (!due || !session) continue;
    needs.push({
      key: `p${item.id}`,
      class: 'parked',
      session_id: session.id,
      title: session.title,
      reason: REASON[item.trigger],
      detail: item.note,
      since: item.dueAt ?? today,
      parked_id: item.id,
      approval_id: null,
      access_id: null,
      work_id: null,
      proposal_id: null,
      deploy_id: null,
    });
  }
  for (const ask of access) {
    const session = byId.get(ask.session_id);
    if (!session || session.state === 'ended') continue;
    needs.push({
      key: `a${ask.id}`,
      class: 'waiting',
      session_id: session.id,
      title: session.title,
      reason: REASON.access,
      detail: `${ask.secret}: ${ask.reason}`,
      since: ask.createdAt,
      parked_id: null,
      approval_id: null,
      access_id: ask.id,
      work_id: null,
      proposal_id: null,
      deploy_id: null,
    });
  }
  for (const ask of work) {
    const session = byId.get(ask.session_id);
    if (!session) continue;
    needs.push({
      key: `w${ask.id}`,
      class: 'waiting',
      session_id: session.id,
      title: session.title,
      reason: REASON.work,
      detail: `${ask.project}: ${ask.title}`,
      since: ask.createdAt,
      parked_id: null,
      approval_id: null,
      access_id: null,
      work_id: ask.id,
      proposal_id: null,
      deploy_id: null,
    });
  }
  for (const ask of proposals) {
    const session = byId.get(ask.session_id);
    if (!session) continue;
    needs.push({
      key: `r${ask.id}`,
      class: 'waiting',
      session_id: session.id,
      title: session.title,
      reason: REASON.proposal,
      detail: `${ask.name}: ${ask.note}`,
      since: ask.createdAt,
      parked_id: null,
      approval_id: null,
      access_id: null,
      work_id: null,
      proposal_id: ask.id,
      deploy_id: null,
    });
  }
  for (const ask of deploys) {
    const session = byId.get(ask.session_id);
    if (!session) continue;
    needs.push({
      key: `d${ask.id}`,
      class: 'waiting',
      session_id: session.id,
      title: session.title,
      reason: REASON.deploy,
      detail: `${ask.ref} to ${ask.target}${ask.reason ? `: ${ask.reason}` : ''}`,
      since: ask.createdAt,
      parked_id: null,
      approval_id: null,
      access_id: null,
      work_id: null,
      proposal_id: null,
      deploy_id: ask.id,
    });
  }
  return needs.sort(
    (a, b) => ORDER[a.class] - ORDER[b.class] || a.since.getTime() - b.since.getTime(),
  );
}
