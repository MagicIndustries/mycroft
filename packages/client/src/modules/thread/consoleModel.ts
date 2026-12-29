import type { ThreadGrouping } from '@app/shared/thread/headline.js';
import { THREAD_STATE, type ThreadCard } from '@app/shared/thread/threadConsole.js';

// The console's own rules, kept apart from the screen so they can be tested:
// the order threads are listed in, how the keyboard moves through them, and
// how a typed @name is completed.

// A display choice, not a measured figure: closed threads are history, so only
// the latest few are listed. The rest stay in the Threads record list.
export const DONE_SHOWN = 5;

// The most threads shown side by side. A display choice: beyond this a pane is
// too narrow to read on a laptop screen.
export const MAX_PANES = 3;

export const STATE_LABEL: Record<ThreadCard['state'], string> = {
  needs_you: 'Needs you',
  stuck: 'Stuck',
  running: 'Running',
  waiting: 'Waiting for room',
  idle: 'Idle',
  unstarted: 'Not started',
  stale: 'Stale',
  done: 'Done',
};

/**
 * The threads the list shows. The thread a piece of the core's work is done
 * in (kind `item`) is never one of them: the thread it belongs to shows its
 * pieces in the Work list tab, and its card says how they stand.
 */
export const inList = <T extends Pick<ThreadCard, 'kind'>>(threads: readonly T[]): T[] =>
  threads.filter((t) => t.kind !== 'item');

/** Threads in list order: by state, most pressing first, then most recently active. */
export function orderThreads(threads: ThreadCard[]): ThreadCard[] {
  const at = (t: ThreadCard) => new Date(t.activeAt).getTime();
  const byState = THREAD_STATE.map((state) =>
    threads.filter((t) => t.state === state).sort((a, b) => at(b) - at(a)),
  );
  // A pinned thread is listed whatever its state, so it never counts as history.
  // Nor does a finished helper: it is part of its parent's record, listed
  // (folded away, see foldFinished) for as long as its parent is, and it does
  // not take one of the few places kept for closed threads.
  const kept = (group: ThreadCard[]) => {
    let left = DONE_SHOWN;
    return group.filter((t) => t.pinOrder != null || t.kind === 'helper' || left-- > 0);
  };
  const all = byState.flatMap((group, i) => (THREAD_STATE[i] === 'done' ? kept(group) : group));
  const ids = new Set(all.map((t) => t.id));
  const orphan = (t: ThreadCard) =>
    t.kind === 'helper' &&
    t.state === 'done' &&
    t.pinOrder == null &&
    (t.parent_id == null || !ids.has(t.parent_id));
  // Dropping one helper can leave a helper of its own without a parent.
  for (let found = true; found; ) {
    found = false;
    for (const t of all)
      if (ids.has(t.id) && orphan(t)) {
        ids.delete(t.id);
        found = true;
      }
  }
  return all.filter((t) => ids.has(t.id));
}

export interface Waiting {
  thread: ThreadCard;
  /** Why it waits on the operator, in words. */
  reason: string;
  since: Date;
}

/**
 * What waits on the operator, across every thread, longest wait first: one
 * line per thread, for its need that has waited longest.
 */
export function needsYou(threads: ThreadCard[]): Waiting[] {
  const at = (d: Date) => new Date(d).getTime();
  return threads
    .flatMap((thread) => {
      const [first] = [...thread.needs].sort((a, b) => at(a.since) - at(b.since));
      return first ? [{ thread, reason: first.detail ?? first.reason, since: first.since }] : [];
    })
    .sort((a, b) => at(a.since) - at(b.since));
}

/**
 * The heading a thread is listed under: `pinned`, or a key of whatever the
 * list is grouped by (a state, a body of work, a machine).
 */
export type ListGroup = string;
export const GROUP_LABEL: Record<string, string> = { ...STATE_LABEL, pinned: 'Pinned' };

export interface ListedThread {
  thread: ThreadCard;
  /** How many splits deep it sits under a thread that is also listed. */
  depth: number;
  /**
   * The heading it is listed under: pinned, when it or the thread it sits
   * under is; else what its whole tree is grouped by.
   */
  group: ListGroup;
  /** That heading in words. */
  label: string;
  /** By project, what the heading sits under (mycroft, for Web Clipper), when it sits under something. */
  within?: string | null;
}

export const NO_PROJECT = 'No project yet';
export const NOT_STARTED = 'Not started';
/**
 * The heading Mycroft's own threads are listed under: its standing threads,
 * which belong to no project of the operator's. The console keeps them in a
 * section of their own at the foot of the list (the operator's ask, 2026-12-23).
 */
export const SYSTEM = 'System';

/** What a thread is filed under: its initiative or area, failing that its repo project. */
export const filedUnder = (thread: ThreadCard): string =>
  thread.headline ?? thread.project ?? NO_PROJECT;

/** Where a thread runs: the machine of a session still at work for it, else of its latest. */
export function runsAt(thread: ThreadCard): string {
  const live = thread.workers.find((w) => w.state !== 'ended') ?? thread.workers.at(-1);
  return live?.node ?? NOT_STARTED;
}

/**
 * Threads as the console lists them: a thread that split out of another sits
 * under it, indented, and a whole tree is placed by the most pressing state
 * anywhere in it, so a split thread that needs the operator lifts its parent
 * up the list with it. A thread whose parent is not listed stands on its own.
 * Pinned threads come first, in the operator's order, each with what split out
 * of it; a pinned thread that split out of another is listed up there, not
 * under its parent.
 *
 * The rest are grouped by `by`: how pressing each tree is (the default), what
 * it is filed under, or where it runs. Grouped another way than by state, the
 * list holds still: headings in name order (pinned ones first, in pin order),
 * trees newest first, and only the threads under a thread reorder.
 */
export function listThreads(threads: ThreadCard[], by: ThreadGrouping = 'state'): ListedThread[] {
  const shown = orderThreads(threads);
  const ids = new Set(shown.map((t) => t.id));
  const parentOf = (t: ThreadCard) =>
    t.pinOrder == null && t.parent_id != null && t.parent_id !== t.id && ids.has(t.parent_id)
      ? t.parent_id
      : null;
  const children = (id: number) => shown.filter((t) => parentOf(t) === id);
  const rank = (t: ThreadCard, seen: Set<number>): number => {
    if (seen.has(t.id)) return THREAD_STATE.length;
    seen.add(t.id);
    return Math.min(THREAD_STATE.indexOf(t.state), ...children(t.id).map((c) => rank(c, seen)));
  };
  // By state, a tree goes where its most pressing thread does. Grouped any
  // other way, the list holds still: the operator places threads and projects
  // himself by dragging (pinning), and nothing moves them because one got busy
  // or went quiet (the operator, 2026-12-28). Newest first, so a new thread
  // shows at the top of its heading. Only the threads under a thread reorder,
  // the active ones first (see `children`).
  const roots = shown
    .filter((t) => parentOf(t) === null)
    .map((t, order) => ({ t, order, rank: rank(t, new Set()) }))
    .sort((a, b) =>
      by === 'state'
        ? a.rank - b.rank || a.order - b.order
        : (a.t.pinOrder ?? Number.POSITIVE_INFINITY) - (b.t.pinOrder ?? Number.POSITIVE_INFINITY) ||
          b.t.id - a.t.id,
    );
  const out: ListedThread[] = [];
  const walk = (
    t: ThreadCard,
    depth: number,
    group: ListGroup,
    label: string,
    within?: string | null,
  ) => {
    if (out.some((row) => row.thread.id === t.id)) return;
    out.push({ thread: t, depth, group, label, ...(within ? { within } : {}) });
    for (const child of children(t.id)) walk(child, depth + 1, group, label, within);
  };
  const pinned = roots
    .filter((r) => r.t.pinOrder != null)
    .sort((a, b) => (a.t.pinOrder ?? 0) - (b.t.pinOrder ?? 0) || a.t.id - b.t.id);
  // By project, a pinned thread stays with its project and lifts the whole
  // project to the top (see below); otherwise the pinned threads come first
  // under a heading of their own.
  if (by !== 'project')
    for (const root of pinned) walk(root.t, 0, 'pinned', GROUP_LABEL['pinned'] ?? 'Pinned');
  const rest =
    by === 'project'
      ? [...pinned, ...roots.filter((r) => r.t.pinOrder == null)]
      : roots.filter((r) => r.t.pinOrder == null);
  if (by === 'state') {
    for (const root of rest) {
      const state = THREAD_STATE[root.rank] ?? root.t.state;
      walk(root.t, 0, state, STATE_LABEL[state]);
    }
    return out;
  }
  // By project, Mycroft's own threads are a group of their own: they belong to
  // no project of the operator's.
  const nameOf = (t: ThreadCard) =>
    by === 'project' ? (t.owner === 'mycroft' ? SYSTEM : filedUnder(t)) : runsAt(t);
  // By project, the threads with no project come after every project, and
  // System after those.
  const groups = new Map<string, typeof rest>();
  for (const root of rest)
    groups.set(nameOf(root.t), [...(groups.get(nameOf(root.t)) ?? []), root]);
  const after = (name: string) => (name === SYSTEM ? 2 : name === NO_PROJECT ? 1 : 0);
  // A project with a pinned thread comes before every project without one, in
  // the order of the pins: pinning a thread is how a project is kept at the top.
  const pin = (members: typeof rest) =>
    Math.min(...members.map((r) => r.t.pinOrder ?? Number.POSITIVE_INFINITY));
  const fullName = (name: string, members: typeof rest) => {
    const within = members.find((r) => r.t.headlineWithin)?.t.headlineWithin;
    return within && members[0]?.t.owner !== 'mycroft' ? `${within} › ${name}` : name;
  };
  const sorted =
    by === 'project'
      ? [...groups].sort(
          ([x, xs], [y, ys]) =>
            (Number.isFinite(pin(xs)) ? 0 : 1) - (Number.isFinite(pin(ys)) ? 0 : 1) ||
            (Number.isFinite(pin(xs))
              ? pin(xs) - pin(ys)
              : after(x) - after(y) ||
                // A heading that sits under something sorts with it: "Emagineer
                // platform › V2 Design" next to "Emagineer platform".
                fullName(x, xs).localeCompare(fullName(y, ys), 'en', { sensitivity: 'base' })),
        )
      : [...groups].sort(
          ([x], [y]) =>
            Number(x === NOT_STARTED) - Number(y === NOT_STARTED) ||
            x.localeCompare(y, 'en', { sensitivity: 'base' }),
        );
  // By project, what a heading sits under (Web Clipper under mycroft), and
  // headings under the same thing kept together, where the first of them comes.
  const withinOf = (members: typeof rest) =>
    by === 'project' && members[0]?.t.owner !== 'mycroft'
      ? (members.find((r) => r.t.headlineWithin)?.t.headlineWithin ?? null)
      : null;
  const ordered: typeof sorted = [];
  for (const entry of sorted) {
    if (ordered.includes(entry)) continue;
    const within = withinOf(entry[1]);
    ordered.push(entry);
    if (within && !Number.isFinite(pin(entry[1])))
      for (const other of sorted)
        if (
          !ordered.includes(other) &&
          !Number.isFinite(pin(other[1])) &&
          withinOf(other[1]) === within
        )
          ordered.push(other);
  }
  for (const [name, members] of ordered) {
    const within = withinOf(members);
    for (const root of members) walk(root.t, 0, `${by}:${name}`, name, within);
  }
  return out;
}

/** One thing drawn in the list: a thread, or a thread's finished helpers folded into one row. */
export type RailItem =
  | { kind: 'row'; row: ListedThread }
  | {
      kind: 'fold';
      /** The thread whose finished helpers these are. */
      parent: number;
      depth: number;
      group: ListGroup;
      label: string;
      count: number;
      open: boolean;
      /** What is folded: a thread's finished helpers, or the threads under a primary thread that are not shown. */
      of?: 'helpers' | 'threads';
      /** Of the folded threads, how many are at work. */
      running?: number;
    };

/**
 * The list with each thread's finished helpers folded into one row, placed
 * where the first of them would be. A helper that is still at work is always
 * listed. The folded ones are listed again under the row when its thread is in
 * `open`; and one that is in `keep` (it is selected) is listed whatever else,
 * with what it set off, so what the operator is looking at never disappears.
 */
export function foldFinished(
  rows: ListedThread[],
  open: ReadonlySet<number>,
  keep: readonly number[] = [],
): RailItem[] {
  const finished = (row: ListedThread) =>
    row.depth > 0 && row.thread.kind === 'helper' && row.thread.state === 'done';
  // The thread each row sits under: the nearest row above it one step less deep.
  const above: number[] = [];
  const parents = rows.map((row) => {
    above.length = row.depth;
    const parent = above[row.depth - 1] ?? null;
    above[row.depth] = row.thread.id;
    return parent;
  });
  const counts = new Map<number, number>();
  rows.forEach((row, i) => {
    const parent = parents[i];
    if (parent != null && finished(row)) counts.set(parent, (counts.get(parent) ?? 0) + 1);
  });
  const out: RailItem[] = [];
  const folded = new Set<number>();
  for (let i = 0; i < rows.length; ) {
    const row = rows[i] as ListedThread;
    const parent = parents[i];
    if (parent == null || !finished(row)) {
      out.push({ kind: 'row', row });
      i += 1;
      continue;
    }
    // The helper and whatever it set off move together.
    let end = i + 1;
    while (end < rows.length && (rows[end]?.depth ?? 0) > row.depth) end += 1;
    const tree = rows.slice(i, end);
    if (!folded.has(parent)) {
      folded.add(parent);
      out.push({
        kind: 'fold',
        parent,
        depth: row.depth,
        group: row.group,
        label: row.label,
        count: counts.get(parent) ?? 0,
        open: open.has(parent),
      });
    }
    if (open.has(parent) || tree.some((r) => keep.includes(r.thread.id)))
      for (const r of tree) out.push({ kind: 'row', row: r });
    i = end;
  }
  return out;
}

/**
 * The list as steps: under each heading its primary threads (the ones that
 * stand on their own), and under each primary thread only what matters now.
 * That is the thread under it that was most recently active, any thread under
 * it that needs the operator, and any that is selected (`keep`), so what they
 * are looking at never disappears. The rest are folded into one row saying how
 * many there are and how many are at work.
 *
 * A primary thread in `open`, or one whose heading is in `openGroups`, is
 * listed in full, every thread under it at its depth, with the row there to
 * fold it again.
 */
export function stepRail(
  rows: ListedThread[],
  open: ReadonlySet<number>,
  keep: readonly number[] = [],
  openGroups: ReadonlySet<string> = new Set(),
): RailItem[] {
  const out: RailItem[] = [];
  const at = (row: ListedThread) => new Date(row.thread.activeAt).getTime();
  for (let i = 0; i < rows.length; ) {
    const primary = rows[i] as ListedThread;
    let end = i + 1;
    while (end < rows.length && (rows[end]?.depth ?? 0) > primary.depth) end += 1;
    const under = rows.slice(i + 1, end);
    out.push({ kind: 'row', row: primary });
    i = end;
    if (under.length === 0) continue;
    const fold = (count: number, isOpen: boolean, hidden: ListedThread[]): RailItem => ({
      kind: 'fold',
      parent: primary.thread.id,
      depth: primary.depth + 1,
      group: primary.group,
      label: primary.label,
      count,
      open: isOpen,
      of: 'threads',
      running: hidden.filter((r) => r.thread.state === 'running').length,
    });
    if (open.has(primary.thread.id) || openGroups.has(primary.group)) {
      for (const row of under) out.push({ kind: 'row', row });
      // One thread under it is listed either way, so there is nothing to fold.
      if (under.length > 1) out.push(fold(under.length - 1, true, []));
      continue;
    }
    const children = under.filter((row) => row.depth === primary.depth + 1);
    const latest = [...children].sort((a, b) => at(b) - at(a))[0];
    const shown = under.filter(
      (row) => row === latest || row.thread.state === 'needs_you' || keep.includes(row.thread.id),
    );
    for (const row of shown) out.push({ kind: 'row', row });
    const hidden = under.filter((row) => !shown.includes(row));
    if (hidden.length > 0) out.push(fold(hidden.length, false, hidden));
  }
  return out;
}

/**
 * The pinned threads after one is dragged: put before another pinned thread,
 * at the end of the pinned ones (`before` null), or let go (`pin` false).
 */
export function arrangePins(
  pinned: number[],
  moved: number,
  to: { pin: true; before: number | null } | { pin: false },
): number[] {
  const rest = pinned.filter((id) => id !== moved);
  if (!to.pin) return rest;
  const at = to.before === null ? -1 : rest.indexOf(to.before);
  rest.splice(at === -1 ? rest.length : at, 0, moved);
  return rest;
}

// PLACEHOLDERS, not measured: how long typing has to pause before what is in
// the box is looked at for a split, and how much it has to have changed since
// it was last looked at. They only pace the looking; nothing waits on it.
// Replace them from how often a suggestion arrives too late or too often.
export const SUGGEST_PAUSE_MS = 1200;
export const SUGGEST_GROWTH = 12;

/** Whether what is in the box is worth looking at again for a split. */
export function worthChecking(text: string, lastChecked: string | undefined): boolean {
  const now = text.trim();
  if (now === '' || now.startsWith('/') || now.startsWith('@')) return false;
  if (lastChecked === undefined) return true;
  return (
    Math.abs(now.length - lastChecked.length) >= SUGGEST_GROWTH || !now.startsWith(lastChecked)
  );
}

/** The thread one step up or down the list from this one; the first or last from nowhere. */
export function step(order: number[], from: number | null, delta: 1 | -1): number | null {
  if (order.length === 0) return null;
  const index = from === null ? -1 : order.indexOf(from);
  if (index === -1) return (delta === 1 ? order[0] : order[order.length - 1]) ?? null;
  return order[Math.min(order.length - 1, Math.max(0, index + delta))] ?? null;
}

/** A title as it is typed after @: lower case, hyphens for spaces. */
export const handle = (title: string) =>
  title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

/**
 * Finish an @name being typed. Null when the text is not a bare @name or
 * nothing fits. The thread's number is used when two titles would read the same.
 */
export function completeName(text: string, threads: ThreadCard[]): string | null {
  const typed = /^@(\S*)$/.exec(text);
  if (!typed) return null;
  const want = (typed[1] ?? '').toLowerCase();
  const match = threads.find((t) => handle(t.title).includes(want));
  if (!match) return null;
  const same = threads.filter((t) => handle(t.title) === handle(match.title)).length > 1;
  return `@${same ? match.id : handle(match.title)} `;
}

/** The one thread the prompt is for: only when exactly one is selected. */
export const targetOf = (selection: number[]): number | null =>
  selection.length === 1 ? (selection[0] ?? null) : null;

/** Whether the caret sits on the first, or the last, line of the text. */
export function caretAtEdge(text: string, caret: number, edge: 'first' | 'last'): boolean {
  return edge === 'first'
    ? !text.slice(0, caret).includes('\n')
    : !text.slice(caret).includes('\n');
}

// ---- a thread's history, as it is drawn ----

/** One thing drawn in a thread's history: a line, or a run of background lines folded into one row. */
export type Drawn<T> =
  | { kind: 'line'; item: T }
  | { kind: 'fold'; key: string; items: T[] }
  | { kind: 'new'; key: 'new' };

// A display choice: a run of background lines this long or longer is folded
// into one row. Shorter runs are short enough to read past.
export const FOLD_FROM = 3;

/**
 * A thread's lines in the order they are drawn. Runs of background lines are
 * folded, so what was said to the operator is not lost among housekeeping, and
 * a marker is put before the first line that arrived after they last looked.
 * A run is not folded across that marker.
 */
export function drawn<T extends { key: string; voice: string; at: Date }>(
  items: T[],
  /** When the operator last had this thread open; null the first time. */
  seenAt: Date | null,
): Drawn<T>[] {
  const out: Drawn<T>[] = [];
  let run: T[] = [];
  const flush = () => {
    const first = run[0];
    if (first && run.length >= FOLD_FROM)
      out.push({ kind: 'fold', key: `f${first.key}`, items: run });
    else for (const item of run) out.push({ kind: 'line', item });
    run = [];
  };
  const since = seenAt === null ? null : new Date(seenAt).getTime();
  // Only worth marking when something was already seen and something is new.
  const firstNew =
    since === null ? -1 : items.findIndex((item) => new Date(item.at).getTime() > since);
  items.forEach((item, index) => {
    if (index === firstNew && index > 0) {
      flush();
      out.push({ kind: 'new', key: 'new' });
    }
    if (item.voice === 'background') run.push(item);
    else {
      flush();
      out.push({ kind: 'line', item });
    }
  });
  flush();
  return out;
}

/**
 * The lines of a thread's history that are drawn at all. A thread Mycroft's
 * core speaks for never draws its background lines, folded or not, whatever
 * the browser's setting: its conversation is what was said and nothing else.
 * Any other thread leaves them out only when the setting hides them.
 */
export function linesShown<T extends { voice: string }>(
  items: T[],
  background: 'folded' | 'shown' | 'hidden',
  core: boolean,
): T[] {
  return core || background === 'hidden'
    ? items.filter((item) => item.voice !== 'background')
    : items;
}

export const pictureKey = (path: string): string => path.split('/').slice(-2).join('/');

/**
 * Where in a history each picture is last mentioned, by picture: it is drawn
 * there and nowhere earlier, so the newest version is what is seen and the same
 * picture is not drawn over and over down the page. Only what is said to the
 * operator or by them is read.
 */
export function latestPictures(
  items: readonly { key: string; voice: string; text: string }[],
  picturesIn: (text: string) => string[],
): Map<string, string> {
  const latest = new Map<string, string>();
  for (const item of items)
    if (item.voice === 'speaks' || item.voice === 'you')
      for (const path of picturesIn(item.text)) latest.set(pictureKey(path), item.key);
  return latest;
}

const clockAt = (at: Date | string) =>
  new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

/**
 * Whether mail waiting for a thread is only in line behind the turn its session
 * is taking, which is the normal way a message goes in, and nothing to warn
 * about. The operator read the warning-coloured mark on "rn notes test" as
 * something stuck when it was a message four minutes old (2026-12-27). Mail
 * that sits too long turns the thread needs-you on the server (stuckMail).
 */
export function mailInLine(thread: Pick<ThreadCard, 'state' | 'mail'>): boolean {
  return Boolean(thread.mail) && thread.state === 'running';
}

/**
 * The threads under this one, at any depth, that are waiting on the operator.
 * A question from a split-out thread was shown only on that thread while the
 * operator worked in the one it came from, and was missed (thread 194,
 * 2026-12-27): the thread it came from shows them too.
 */
/** A thread's whole chain: the top thread it sits under, and every thread below that. */
export function chainOf(threads: Pick<ThreadCard, 'id' | 'parent_id'>[], id: number): Set<number> {
  const parent = new Map(threads.map((t) => [t.id, t.parent_id ?? null]));
  let top = id;
  for (let hops = 0; hops < 50; hops++) {
    const up = parent.get(top);
    if (up === null || up === undefined) break;
    top = up;
  }
  const under = new Map<number, number[]>();
  for (const t of threads)
    if (t.parent_id != null) under.set(t.parent_id, [...(under.get(t.parent_id) ?? []), t.id]);
  const found = new Set<number>([top, id]);
  const queue = [...(under.get(top) ?? [])];
  while (queue.length > 0) {
    const next = queue.shift() as number;
    if (found.has(next)) continue;
    found.add(next);
    queue.push(...(under.get(next) ?? []));
  }
  return found;
}

export function waitingBelow(
  threads: Pick<ThreadCard, 'id' | 'parent_id' | 'state'>[],
  id: number,
): number[] {
  const under = new Map<number, number[]>();
  for (const t of threads)
    if (t.parent_id != null) under.set(t.parent_id, [...(under.get(t.parent_id) ?? []), t.id]);
  const state = new Map(threads.map((t) => [t.id, t.state]));
  const found: number[] = [];
  const seen = new Set<number>([id]);
  const queue = [...(under.get(id) ?? [])];
  while (queue.length > 0) {
    const next = queue.shift() as number;
    if (seen.has(next)) continue;
    seen.add(next);
    if (state.get(next) === 'needs_you') found.push(next);
    queue.push(...(under.get(next) ?? []));
  }
  return found;
}

/**
 * What a thread is doing and what typing in it will do, in plain words, for
 * its header and its prompt box. The operator could not tell that thread 194
 * was stuck, or that a closed thread was no longer listening (2026-12-27).
 */
export function conditionOf(
  thread: Pick<
    ThreadCard,
    | 'state'
    | 'kind'
    | 'parentTitle'
    | 'stoppedAt'
    | 'mail'
    | 'workers'
    | 'blocked'
    | 'needs'
    | 'waitingOn'
    | 'deploying'
  >,
): { now: string; typing: string } {
  const mail = !thread.mail
    ? ''
    : mailInLine(thread)
      ? ` ${thread.mail.count === 1 ? 'Your message' : `${thread.mail.count} messages`} from ${clockAt(thread.mail.since)} ${thread.mail.count === 1 ? 'reaches' : 'reach'} its session at its next step.`
      : ` ${thread.mail.count === 1 ? '1 message' : `${thread.mail.count} messages`} waiting to reach its session, since ${clockAt(thread.mail.since)}.`;
  const parent = thread.parentTitle ?? null;
  switch (thread.state) {
    case 'done':
      if (thread.kind === 'helper')
        return {
          now: 'Finished; its work went back to the session that started it.',
          typing: 'This helper has finished. Alt ↑ ↓ moves to another thread.',
        };
      return parent
        ? {
            now: `Closed. Its last report went back to "${parent}".`,
            typing: `Closed: typing here goes to "${parent}", the thread it came from.`,
          }
        : {
            now: 'Closed. It takes no more prompts.',
            typing: 'Closed: it takes no more prompts. /reopen opens it again.',
          };
    case 'needs_you':
      return {
        now: `Waiting on you: ${thread.blocked ?? thread.needs[0]?.reason ?? 'see below'}${mail}`,
        typing: 'Typing here answers it.',
      };
    case 'running': {
      const doing = thread.workers.find((w) => w.state === 'working')?.command;
      return {
        now: `Working${doing ? `: ${doing}.` : '.'}${mail}`,
        typing: 'Working: what you type goes in when its current turn ends.',
      };
    }
    case 'waiting':
      return {
        now: `Waiting for room to start.${mail}`,
        typing: 'Waiting for room: what you type is sent when it starts.',
      };
    case 'unstarted':
      return { now: `Not started.${mail}`, typing: 'Typing here starts it.' };
    default:
      if (thread.waitingOn)
        return {
          now: `Waiting on a job it started: ${thread.waitingOn.said ?? thread.waitingOn.job}${mail}`,
          typing: 'It picks up by itself when the job ends; type here meanwhile.',
        };
      return {
        now: `${finishedTurn(thread)}${lastLine(thread) ? ` It last said: ${lastLine(thread)}` : ''} Still open; nothing is running.${mail}`,
        typing: 'Nothing is running: typing here carries it on.',
      };
  }
}

/** "Finished its turn at 10:07." for a thread whose session is not at work. */
function finishedTurn(thread: Pick<ThreadCard, 'stoppedAt'>): string {
  return thread.stoppedAt
    ? `Finished its turn at ${clockAt(thread.stoppedAt)}.`
    : 'Its session is not at work.';
}

/** The line its latest session last gave on where the work stands, when it gave one. */
function lastLine(thread: Pick<ThreadCard, 'workers'>): string | null {
  const line = [...thread.workers]
    .reverse()
    .find((w) => w.line)
    ?.line?.trim();
  if (!line) return null;
  return line.length > 200 ? `${line.slice(0, 199)}…` : line;
}

/** The threads under this one, at any depth, nearest first. */
export function threadsBelow<T extends Pick<ThreadCard, 'id' | 'parent_id'>>(
  threads: T[],
  id: number,
): T[] {
  const under = new Map<number, T[]>();
  for (const t of threads)
    if (t.parent_id != null) under.set(t.parent_id, [...(under.get(t.parent_id) ?? []), t]);
  const found: T[] = [];
  const seen = new Set<number>([id]);
  const queue = [...(under.get(id) ?? [])];
  while (queue.length > 0) {
    const next = queue.shift() as T;
    if (seen.has(next.id)) continue;
    seen.add(next.id);
    found.push(next);
    queue.push(...(under.get(next.id) ?? []));
  }
  return found;
}

export type StatusTone = 'you' | 'stuck' | 'working' | 'queued' | 'stopped' | 'done';

export interface ThreadStatus {
  tone: StatusTone;
  /** What it is doing, in a few words, drawn large. */
  headline: string;
  /** What that means for the operator: what they need do, or that they need do nothing. */
  detail: string;
  /** Mail in line behind the turn under way, said on its own line so it is not missed. */
  queued: string | null;
  /** What the threads under it are doing, most pressing first; empty when it has none. */
  below: { tone: StatusTone; label: string; ids: number[] }[];
}

type StatusThread = Pick<
  ThreadCard,
  | 'id'
  | 'parent_id'
  | 'title'
  | 'state'
  | 'kind'
  | 'parentTitle'
  | 'stoppedAt'
  | 'mail'
  | 'workers'
  | 'blocked'
  | 'needs'
  | 'waitingOn'
  | 'deploying'
>;

/**
 * The one thing the operator reads on opening a thread: whether it is done,
 * working, waiting on something, waiting on them, or stuck, with what the
 * threads under it are doing. The operator came back to "rn notes test" and
 * could not tell any of that from the small grey line under the title, nor
 * that a question was waiting in a thread under it (2026-12-27).
 */
export function statusOf(thread: StatusThread, threads: StatusThread[]): ThreadStatus {
  const under = threadsBelow(threads, thread.id);
  const asking = under.filter((t) => t.state === 'needs_you');
  const count = (tone: StatusTone, label: string, list: StatusThread[]) =>
    list.length === 0
      ? []
      : [{ tone, label: `${list.length} ${label}`, ids: list.map((t) => t.id) }];
  const below = [
    ...count('you', 'waiting on you', asking),
    ...count(
      'working',
      'working',
      under.filter((t) => t.state === 'running' || t.state === 'waiting'),
    ),
    ...count(
      'stopped',
      'idle, still open',
      under.filter((t) => t.state === 'idle' || t.state === 'stale' || t.state === 'unstarted'),
    ),
    ...count(
      'done',
      'done',
      under.filter((t) => t.state === 'done'),
    ),
  ];
  const mail = thread.mail ?? null;
  const yours = mail
    ? `${mail.count === 1 ? 'Your message' : `${mail.count} of your messages`} from ${clockAt(mail.since)}`
    : '';
  const queued =
    mail && thread.state === 'running'
      ? `${yours} ${mail.count === 1 ? 'reaches' : 'reach'} its session at its next step.`
      : null;
  const said = (tone: StatusTone, headline: string, detail: string): ThreadStatus => ({
    tone,
    headline,
    detail,
    queued,
    below,
  });
  if (thread.state === 'needs_you')
    return said(
      'you',
      'Waiting on you',
      `${thread.blocked ?? thread.needs[0]?.reason ?? 'See the box below.'} Answer in the box below, or type here.`,
    );
  if (asking.length > 0)
    return said(
      'you',
      asking.length === 1
        ? `Waiting on you in "${asking[0]?.title}"`
        : `${asking.length} threads under this one are waiting on you`,
      'Answer in the box below without leaving this thread.',
    );
  // A deployment for it is under way: that is what it is doing, whatever its
  // session is (thread 191, 2026-12-27).
  if (thread.deploying)
    return said(
      'working',
      `${thread.deploying.state === 'running' ? 'Deploying' : thread.deploying.state === 'held' ? 'Waiting for your yes to deploy' : 'Queued to deploy'} ${thread.deploying.project} to ${thread.deploying.environment}`,
      `Deployment #${thread.deploying.id}. I will tell you when it is done; you can type here meanwhile.`,
    );
  // Stuck only once it has waited longer than any turn plausibly takes (the
  // server decides: mail.lost). Before that it is waiting on something, and
  // the operator is told what, as they were when they sent it: the console
  // called a line typed a minute before "stuck" (thread 191, 2026-12-27).
  if (mail && thread.state !== 'running')
    return mail.lost
      ? said(
          'stuck',
          'Stuck: your message has not gone in',
          `${yours} has not reached its session. Mycroft retries every two minutes; /interrupt stops what the session is doing and starts it on your message.`,
        )
      : said(
          'queued',
          mail.count === 1 ? 'Your message is waiting' : 'Your messages are waiting',
          mail.why ?? `${yours} goes in when its session is free.`,
        );
  switch (thread.state) {
    case 'running': {
      const worker = thread.workers.find((w) => w.state === 'working') ?? thread.workers[0];
      const doing = worker?.line ?? worker?.command ?? null;
      return said(
        'working',
        'Working',
        doing ? `Now: ${doing}` : 'Its session is taking a turn. Nothing is needed from you.',
      );
    }
    case 'waiting':
      return said(
        'queued',
        'Queued: waiting for room to start',
        `${thread.blocked ?? 'Other work is using the room it needs.'} It starts by itself; nothing is needed from you.`,
      );
    case 'done': {
      const open = under.filter((t) => t.state !== 'done').length;
      return said(
        'done',
        'Done and closed',
        `${
          thread.kind === 'helper'
            ? 'Its work went back to the session that started it.'
            : thread.parentTitle
              ? `Its report went back to "${thread.parentTitle}". Typing here goes there too.`
              : 'It takes no more prompts; /reopen opens it again.'
        }${open > 0 ? ` ${open} ${open === 1 ? 'thread' : 'threads'} under it ${open === 1 ? 'is' : 'are'} still open.` : ''}`,
      );
    }
    case 'unstarted':
      return said('stopped', 'Not started', 'Typing here starts it.');
    default:
      // Its turn is over but a job it started is still going (a deploy, a test
      // run): that is what the operator needs to know, not that it "stopped"
      // (thread 191, 2026-12-27).
      if (thread.waitingOn)
        return said(
          'working',
          'Waiting on a job it started',
          `${thread.waitingOn.said ? `${thread.waitingOn.said} ` : ''}(${thread.waitingOn.job}) It picks up by itself when the job ends; you can type here meanwhile.`,
        );
      // What happened, not a bare "stopped" (the operator, 2026-12-28: threads
      // "stopped" with no reason): it finished its turn, and what it last said.
      return said(
        'stopped',
        finishedTurn(thread).replace(/\.$/, ''),
        `${lastLine(thread) ? `It last said: ${lastLine(thread)} ` : ''}Nothing is running and nothing waits on you. It is still open: typing here carries it on.`,
      );
  }
}

const OPERATION_WORDS: Record<string, string> = {
  held: 'waiting for your yes',
  queued: 'queued',
  running: 'deploying',
  done: 'deployed',
  failed: 'failed',
  declined: 'declined',
};

/**
 * One operation on an environment, as the top bar shows it: what goes where,
 * how it stands, and for how long. "⟳ emagineer-core → test · deploying · 3 min".
 */
export function operationLine(
  op: {
    project: string;
    environment: string;
    state: string;
    startedAt: Date | string | null;
    finishedAt: Date | string | null;
  },
  now: Date,
): string {
  const mark = op.state === 'done' ? '✓' : op.state === 'failed' ? '✗' : '⟳';
  const from = op.finishedAt ?? op.startedAt;
  const mins = from
    ? Math.max(0, Math.round((now.getTime() - new Date(from).getTime()) / 60_000))
    : null;
  const when = mins === null ? '' : op.finishedAt ? ` · ${mins} min ago` : ` · ${mins} min`;
  return `${mark} ${op.project} → ${op.environment} · ${OPERATION_WORDS[op.state] ?? op.state}${when}`;
}
