import {
  WORK_LIMIT_FLOORS,
  type WorkLimitKind,
} from '@app/shared/workLimit/workLimit.constants.js';

// How much work may run at once, and how far it may spread without the
// operator. The numbers are records the operator keeps (work limits); nothing
// here carries a figure of its own. With no limit of a kind in force, that
// kind of work is not limited: which is how it was before there were limits.
// Pure, so the rules can be read and tested without a database.

export interface LimitRow {
  name: string;
  kind: WorkLimitKind;
  amount: number;
  status: string;
}
export type InForce = Partial<Record<WorkLimitKind, { name: string; amount: number }>>;

/** The limits that apply: the active ones, and of two of a kind the tighter. */
export function inForce(rows: LimitRow[]): InForce {
  const out: InForce = {};
  for (const row of rows) {
    if (row.status !== 'active') continue;
    const held = out[row.kind];
    const tighter = WORK_LIMIT_FLOORS.includes(row.kind)
      ? (a: number, b: number) => a > b
      : (a: number, b: number) => a < b;
    if (!held || tighter(row.amount, held.amount))
      out[row.kind] = { name: row.name, amount: row.amount };
  }
  return out;
}

// How a prompt that waits for room says so. The words are also how it is
// known to be waiting, so it is tried again when a session stops working.
export const WAITING_FOR_ROOM = 'Waiting for room';
export const isWaitingForRoom = (outcome: string | null) =>
  outcome?.startsWith(WAITING_FOR_ROOM) === true;
// How every hold the operator can lift ends or reads: /go starts the work anyway.
const GO_ANYWAY = 'Say /go to carry on anyway.';
/** Whether these words, kept on a line or a piece of work, say a limit is holding it. */
export const isHeldByLimit = (why: string | null) =>
  isWaitingForRoom(why) || why?.endsWith(GO_ANYWAY) === true;

/**
 * How far work carries on once the operator says /go at the token limit: as
 * much again as the limit allows, counted from what it has used by then. The
 * figure is the operator's own limit, used a second time; nothing new is set.
 */
export const carriedOnTo = (treeTokens: number, limit: number) => treeTokens + limit;

export interface StartFacts {
  /** Sessions working right now, anywhere. */
  working: number;
  /** Tokens used so far by the thread, the thread it split out of, and everything split out of that. */
  treeTokens: number;
  /** The node the session would start on, as just read; left out when no limit asks about it. */
  node?: { name: string; loadPercent: number; memoryAvailableMb: number | null };
  /**
   * For a session on a Claude account: in words, when every account it could
   * run on is past its spill point or full (quota/quota.service pickAccount).
   */
  quota?: string | null;
  /**
   * How far the operator has let this work carry on with /go, in tokens: the
   * token limit asks again once the work is past it. Left out when they never have.
   */
  carriedTo?: number | null;
}

/**
 * Whether a new session may start now. `wait`: there is no room, and there
 * will be when a session stops working; nothing is wanted of the operator.
 * `ask`: the work has used what it was allowed, which only the operator can
 * answer. Null: start it.
 */
export function startHeld(
  limits: InForce,
  facts: StartFacts,
): { wait: string } | { ask: string } | null {
  const tokens = limits.tokens_per_thread;
  if (tokens && facts.treeTokens >= Math.max(tokens.amount, facts.carriedTo ?? 0))
    return {
      ask: `This work has used ${facts.treeTokens.toLocaleString('en-GB')} new tokens (re-reads of its own conversation are not counted), and the limit "${tokens.name}" is ${tokens.amount.toLocaleString('en-GB')}${
        facts.carriedTo
          ? `; you last let it carry on as far as ${facts.carriedTo.toLocaleString('en-GB')}`
          : ''
      }. ${GO_ANYWAY}`,
    };
  // Usage is guarded by the accounts' own spill points, not by a count of
  // sessions (the operator, 2026-12-26): past it on every account, a new
  // session waits, and the router has already moved what it can elsewhere.
  if (facts.quota)
    return {
      wait: `${WAITING_FOR_ROOM}: ${facts.quota}, and no other account is free. It starts when usage drops below the spill point; /go starts it now.`,
    };
  const room = limits.sessions_working;
  if (room && facts.working >= room.amount)
    return {
      wait: `${WAITING_FOR_ROOM}: ${facts.working} ${facts.working === 1 ? 'session is' : 'sessions are'} working and the limit "${room.name}" is ${room.amount}. It starts when one stops; /go starts it now.`,
    };
  // A busy node: nothing is wanted of the operator, and it is looked at again
  // each time the node's load is read.
  const load = limits.node_load_percent;
  if (load && facts.node && facts.node.loadPercent >= load.amount)
    return {
      wait: `${WAITING_FOR_ROOM}: ${facts.node.name} is at ${facts.node.loadPercent}% load and the limit "${load.name}" is ${load.amount}%. It starts when the load drops; /go starts it now.`,
    };
  const memory = limits.node_memory_free_gb;
  // A node whose free memory could not be read is not held: there is nothing to compare.
  if (
    memory &&
    facts.node &&
    facts.node.memoryAvailableMb !== null &&
    facts.node.memoryAvailableMb < memory.amount * 1024
  )
    return {
      wait: `${WAITING_FOR_ROOM}: ${facts.node.name} has ${Math.round(facts.node.memoryAvailableMb / 1024)} GB of memory free and the limit "${memory.name}" asks for ${memory.amount}. It starts when memory is freed; /go starts it now.`,
    };
  return null;
}

// What happened before there were limits, and still does with none in force:
// a session's split of a thread the operator started begins at once, and a
// thread made that way does not start more by itself.
export const SPLIT_DEPTH_UNSET = 1;

export interface SplitFacts {
  /** How many threads above the one asking, counting itself, were split out by a session. */
  depth: number;
  /**
   * Sessions not yet ended under the thread the operator started and everything
   * split out of it, and threads there still to get their first session.
   */
  live: number;
}

/**
 * How many sessions a thread tree has at work or about to have. A session's
 * record appears only when its first hook arrives, seconds after it was
 * started, so an open thread with no session yet is counted as one: otherwise
 * a burst of splits would all see the same count and all pass the limit. A
 * helper never has a session of its own, and a closed thread never gets one.
 */
export function liveInTree(
  threads: { id: number; closedAt: Date | null; kind: string }[],
  sessions: { thread_id: number | null; state: string }[],
): number {
  const withSession = new Set(sessions.map((s) => s.thread_id));
  const live = sessions.filter((s) => s.state !== 'ended').length;
  const toStart = threads.filter(
    (t) => t.kind === 'work' && t.closedAt === null && !withSession.has(t.id),
  ).length;
  return live + toStart;
}

/** Why a session's split may not start by itself and goes to the operator instead; null when it may start. */
export function splitHeld(limits: InForce, facts: SplitFacts): string | null {
  const depth = limits.split_depth;
  const allowed = depth?.amount ?? SPLIT_DEPTH_UNSET;
  if (facts.depth >= allowed)
    return depth
      ? `threads split out by sessions start by themselves ${allowed} deep, by the limit "${depth.name}"`
      : 'a thread a session split out does not start more by itself';
  const crew = limits.sessions_per_thread;
  if (crew && facts.live >= crew.amount)
    return `${facts.live} sessions are already at work under this thread and the limit "${crew.name}" is ${crew.amount}`;
  return null;
}

// The limits Mycroft starts with. STARTING FIGURES, NOT MEASURED: the operator
// asked for recommended defaults (2026-12-19), and each says in its reason what
// it rests on and what should replace it. They are made once and are the
// operator's from then on.
export const STARTING_LIMITS: {
  name: string;
  kind: WorkLimitKind;
  amount: number;
  reason: string;
}[] = [
  {
    name: 'Session splits that start by themselves',
    kind: 'split_depth',
    amount: 2,
    reason:
      'A starting figure. It lets a part that was parcelled out split once more without asking. Until now only one level started by itself; deeper splits have only been made by hand.',
  },
  {
    name: 'Tokens for one thread and its splits',
    kind: 'tokens_per_thread',
    amount: 25_000_000,
    reason:
      'A starting figure, counting new tokens only (re-reads left out). The RN notes test of 2026-12-26, six pieces and nine sessions, used 2.0 million new tokens (29 million with re-reads); this is about twelve times that. Replace it from what real threads use.',
  },
  {
    name: 'Conversation size before a fresh session',
    kind: 'session_context_tokens',
    amount: 150_000,
    reason:
      "A starting figure, from one measurement. Over the main instance's sessions up to 2026-12-22 (190 sessions, 270 turn starts), the median turn began with 45k tokens of conversation (about 41k of that is Claude Code's own start) and 95% of sessions never passed 125k. Every turn that began at 150k or more (26 of them) was in one of two long coordinating threads (167 and 168), which grew to 320-360k. So this replaces only sessions like those. Not measured: how much a session loses by starting over from a handover. Each replacement is recorded (session replacements) with the size it replaced and the new session's first call, so the figure can be moved from evidence.",
  },
];

/**
 * Whether a session should be replaced rather than restarted with its whole
 * conversation: null when not, else the limit it is past. `context` is what
 * its newest model call read; zero when that is not known.
 */
export function replaceAt(
  limits: InForce,
  context: number,
): { name: string; amount: number } | null {
  const limit = limits.session_context_tokens;
  return limit && context > 0 && context >= limit.amount ? limit : null;
}
