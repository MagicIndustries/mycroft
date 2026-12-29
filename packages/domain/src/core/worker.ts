import type { WorkOrder } from './order.js';

// A worker is anything that takes a work order and hands back a result
// packet. Mycroft's core does no work itself: it writes orders and directs
// workers. A worker is always started fresh from its order and ended when its
// piece is done; nothing about it is kept between pieces of work.
//
// The kinds of worker sit behind this one interface, keyed by the name a work
// item carries (`work_item.worker`). Today there is one, a Claude Code
// background session on this machine (workers/claudeCode.ts). Another API, a
// local model, plain code, or a worker on another machine is another entry in
// the registry: the core and the work service know only this file.
//
// However a worker runs, its result comes back the same way: a result packet
// filed against the place it was given (`WorkPlace.thread_id`).

/** Where a piece of work is done, and under what name. */
export interface WorkPlace {
  /** The work item the place is for. */
  item_id: number;
  /** The piece's own thread: its worker's session, its results and its history are kept by it. */
  thread_id: number;
  /**
   * The thread the piece belongs to, which the operator talks in. The piece is
   * done in that thread's folder and repo worktrees, with every other piece of
   * the same thread, so one piece can read what another made.
   */
  parent_id: number;
  /** That thread's title: its repo branches are named from it. */
  parent_title: string;
  /** The project whose repo is brought in to begin with, when there is one. */
  project_id: number | null;
  /** The model asked for, by its name in the catalogue; null leaves it to the kind of worker. */
  model: string | null;
  /** How many workers have been started in this place before. */
  earlier: number;
}

/** A started worker, as its kind knows it. */
export interface WorkerRef {
  item_id: number;
  thread_id: number;
  /** The record of what runs it, once known; a kind that keeps none leaves it null. */
  session_id: number | null;
  /** When it was started: a worker is given a moment to appear before it can be called gone. */
  startedAt: Date | null;
}

/** What else is ended with a worker that is stopped. */
export interface StartedToo {
  /**
   * The folder to clear of what workers left running with no parent, and
   * since when; null while another piece is still at work in the same folder,
   * whose leavings cannot be told from this one's.
   */
  leavings: { folder: string; since: Date } | null;
}

export type WorkerStarted =
  | { ok: true; session_id: number | null }
  /** It could not be started: the reason, in words for the record. */
  | { ok: false; error: string };

export interface Worker {
  /** The name work items carry for this kind. */
  readonly kind: string;
  /** Make ready the place and start a fresh worker on the order. */
  start(order: WorkOrder, place: WorkPlace): Promise<WorkerStarted>;
  /** Put something more in front of a worker while it works. False when it could not be given. */
  note(ref: WorkerRef, text: string): Promise<boolean>;
  /**
   * End the worker for good. Safe to call for one already gone. With
   * `started`, whatever the worker started and left running is ended too: a
   * stopped worker must be fully stopped, or what it left goes on working
   * under whatever takes its place.
   */
  stop(ref: WorkerRef, started?: StartedToo): Promise<void>;
  /** Whether the worker is still there to finish its piece. */
  alive(ref: WorkerRef): Promise<boolean>;
}

const workers = new Map<string, Worker>();

/** Add a kind of worker, or put another in its place (a test, another machine). */
export function registerWorker(worker: Worker): void {
  workers.set(worker.kind, worker);
}

/** The worker of a kind; null for a kind nothing here knows. */
export const workerOf = (kind: string): Worker | null => workers.get(kind) ?? null;

/** The kind a new work item is given when nothing says otherwise. */
export const DEFAULT_WORKER = 'claude_code';
