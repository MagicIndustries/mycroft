import { PLATFORM_RULE } from '../instructions/platformRule.js';

// A work order: one piece of work, with everything a fresh worker needs to do
// it knowing nothing else. It is kept whole on the work item (`order`), so a
// worker can be started again from it at any time. Pure.

export interface WorkOrder {
  /** A few words naming the piece of work. */
  title: string;
  /** What is to be done, in full. */
  ask: string;
  /** What the thread this belongs to is for, as it stood when the order was written. */
  brief: { summary: string; wants: string } | null;
  /** What changed the brief since it was first written, oldest first. */
  amendments: string[];
  /** What the operator changed about the ask: it wins wherever the two disagree. */
  change?: string;
  /** The earlier attempt this takes the place of, which was set aside. */
  replaces?: {
    title: string;
    /** Where the earlier attempt's work was kept, when it left any. */
    kept: string | null;
    /** Whether the earlier attempt's work is worth reading (it stopped on a question or a problem). */
    useful: boolean;
  };
  /**
   * Set when a worker has been at this order before and its work may be in
   * the folder: it ended with nothing to show, was stopped by the operator
   * and set going again, or was set aside and brought back.
   */
  again?: 'ended' | 'held' | 'undone';
  /**
   * True when the piece only reads and writes plain files in the thread's
   * folder and touches none of its repos. Such pieces run together; pieces
   * that work in a repo of the thread run one after the other
   * (work.service's launch).
   */
  scratch?: boolean;
  /**
   * The repos of the thread the piece will read or change, by name. Pieces
   * that share a repo go one after the other; pieces on different repos run
   * together (sequence.ts), and a repo's finished work is delivered once no
   * piece that touches it is still to do. Absent on a piece that is not
   * scratch: it may touch any of the thread's repos (touchedRepos).
   */
  repos?: string[];
  /** Skills from Mycroft's library the worker is to read before it starts, by name. */
  skills?: string[];
  /**
   * The model its worker runs on, by its name in the catalogue, when the
   * operator's line asked for one ("use haiku for this"). Absent, the usual
   * routing chooses (workers/claudeCode.ts).
   */
  model?: string;
  /**
   * True when what the piece finds or makes is something the operator asked
   * to be told or shown (research, a question answered, a file to see): its
   * result is told at once, whatever else is under way (telling.ts).
   */
  tell?: boolean;
  /**
   * True when the operator's line asked for a merge and for this piece
   * together ("merge it and run the import on Test"), and the merge could not
   * be made at once: the piece is started once the merge is made, never
   * before it. Started at once it found the code it needs not yet in main,
   * and stopped, three times over (thread 300, 2026-12-30). While it waits
   * it does not keep its repo from the gate (delivery.ts, atRest).
   */
  afterMerge?: boolean;
  /** The line the operator typed that the piece was started from (a thread entry): pieces of one line are told of together. */
  line?: number;
  /** True for a fix Mycroft started on the way to delivering finished work: the delivery speaks for it. */
  fix?: boolean;
}

/**
 * The repos a piece touches, given the repos its thread has: none for a
 * scratch piece, the ones its order names, and every repo of the thread when
 * it names none (an order from before pieces named their repos, or one whose
 * writer did not say: the careful reading is that it may touch any of them).
 */
export function touchedRepos(
  order: Pick<WorkOrder, 'scratch' | 'repos'>,
  threadRepos: readonly string[],
): string[] {
  if (order.scratch) return [];
  return order.repos && order.repos.length > 0 ? [...order.repos] : [...threadRepos];
}

/**
 * The model in the catalogue a name the operator used stands for ("haiku",
 * "Claude Haiku", "opus 4"): the one whose name is the word they said, or is
 * a word of it. Null when it answers to none, and the usual routing chooses.
 */
export function modelNamed(said: string, catalogue: readonly string[]): string | null {
  const words = said
    .toLowerCase()
    .split(/[^a-z0-9.]+/)
    .filter(Boolean);
  return (
    catalogue.find((name) => name.toLowerCase() === said.trim().toLowerCase()) ??
    catalogue.find((name) => words.includes(name.toLowerCase())) ??
    null
  );
}

const AGAIN: Record<NonNullable<WorkOrder['again']>, string> = {
  ended:
    'An earlier attempt at this ended part way without reporting. Whatever it did is still in the folder: look at what is there first, and carry on from it rather than doing it twice.',
  held: 'This work was stopped part way by the operator and has now been set going again. Whatever was done before is still in the folder: look at what is there first, and carry on from it rather than doing it twice.',
  undone:
    'This work was set aside part way and has now been brought back. Whatever was done before is still in the folder (in a repo, a commit named "Set aside" holds what was not committed): look at what is there first, and carry on from it rather than doing it twice.',
};

const str = (value: unknown): string | undefined =>
  typeof value === 'string' && value.trim() ? value.trim() : undefined;

/** An order as it was stored, read back. What is missing reads as empty, never as a failure. */
export function readOrder(value: unknown): WorkOrder {
  const o = (value ?? {}) as Record<string, unknown>;
  const b = (o['brief'] ?? null) as Record<string, unknown> | null;
  const r = (o['replaces'] ?? null) as Record<string, unknown> | null;
  const again = o['again'];
  const change = str(o['change']);
  return {
    title: str(o['title']) ?? '',
    ask: str(o['ask']) ?? '',
    brief: b ? { summary: str(b['summary']) ?? '', wants: str(b['wants']) ?? '' } : null,
    amendments: Array.isArray(o['amendments']) ? o['amendments'].flatMap((a) => str(a) ?? []) : [],
    ...(change ? { change } : {}),
    ...(r
      ? {
          replaces: {
            title: str(r['title']) ?? '',
            kept: str(r['kept']) ?? null,
            useful: r['useful'] === true,
          },
        }
      : {}),
    ...(again === 'ended' || again === 'held' || again === 'undone' ? { again } : {}),
    ...(o['scratch'] === true ? { scratch: true } : {}),
    ...(Array.isArray(o['repos']) && o['repos'].some((r) => str(r))
      ? { repos: o['repos'].flatMap((r) => str(r) ?? []) }
      : {}),
    ...(Array.isArray(o['skills']) && o['skills'].some((k) => str(k))
      ? { skills: o['skills'].flatMap((k) => str(k) ?? []) }
      : {}),
    ...(str(o['model']) ? { model: str(o['model']) as string } : {}),
    ...(o['tell'] === true ? { tell: true } : {}),
    ...(typeof o['line'] === 'number' && Number.isInteger(o['line']) ? { line: o['line'] } : {}),
    ...(o['fix'] === true ? { fix: true } : {}),
    ...(o['afterMerge'] === true ? { afterMerge: true } : {}),
  };
}

// The folder is the thread's, not the piece's: every piece of the same
// thread's work is done in it, so one can read what another made.
export const SHARED_PLACE =
  'Other pieces of the same work are done in this folder too, some before you and some at the same time: files already here were made by them. Read them freely when your work builds on them. Change or remove only what your own piece is asked to.';

// A worker once cloned a repo for itself inside the thread's folder: its work
// there was on no branch Mycroft knows, and nothing delivered it. Said to
// every worker, whatever its piece.
export const OWN_REPOS =
  'Work in a repo only in the worktree of it Mycroft put in this folder. Never clone a repo, run git init or make a worktree yourself: Mycroft pushes and delivers only from the worktrees it provided, so work committed in a repo you made yourself cannot be delivered. If the work needs a repo that is not in the folder, call list_repos and then bring_repo, and work in the worktree that gives you.';

/**
 * What a worker is told of the operator's standing permission while one is in
 * force (risk/standing.ts). The risk gate applies the terms to each risky
 * action whether or not the worker knows of them; a worker that does not know
 * stops to ask "may I…" for things the operator already allowed, and nobody
 * is there to answer. Telling it changes nothing about what is gated: every
 * risky action is still read against the terms as it is taken, and what the
 * terms keep for the operator still waits for them.
 */
export function standingSaid(standing: { until: string; terms: string }): string[] {
  return [
    'WHAT THE OPERATOR HAS ALREADY ALLOWED',
    '',
    `The operator has left standing permission, in force until ${standing.until}. These are their terms, in their own words:`,
    '',
    standing.terms.trim(),
    '',
    '- Do not stop to ask whether you may do something these terms allow: do it, when this piece of work needs it. Hand back "needs_decision" only for what the terms keep for the operator, or for a choice about the work itself that only they can make.',
    '- What the terms say must not be done, do not do.',
    '- Mycroft reads risky actions against the same terms as you take them. If one is held, it is waiting for the operator; if one is refused, do not try another way to do the same thing.',
    '- The terms say what needs no asking. They do not widen this piece of work: do only what is asked above, and hand it back as said below (Mycroft pushes and delivers it, not you).',
  ];
}

/**
 * The first and only prompt a worker is given: where it is, the ask, the
 * brief it serves, and how it must hand its work back. `place` is what the
 * worker is told about the folder it was started in. `standing` is the
 * operator's standing permission in force when the worker is started; it is
 * not kept on the order, because it ends, and a worker started again from the
 * order later is told what is in force then.
 */
export function orderPrompt(
  order: WorkOrder,
  place: string,
  standing: { until: string; terms: string } | null = null,
): string {
  const out: string[] = [
    'You are doing one piece of work for Mycroft, which runs work for its operator. This message is everything you are given: you have no earlier conversation, and nobody will answer a question while you work. Do this one piece and nothing beyond it.',
    '',
    place.trim(),
    SHARED_PLACE,
    ...(order.scratch
      ? [
          'This piece touches no repo: do it in plain files in the folder, and leave any repo in the folder as it is.',
        ]
      : order.repos && order.repos.length > 0
        ? [
            `This piece works in ${order.repos.length === 1 ? `the repo ${order.repos[0]}` : `the repos ${order.repos.join(' and ')}`}: ${order.repos.length === 1 ? 'the worktree of that name' : 'the worktrees of those names'} in the folder. Leave any other repo in the folder as it is.`,
          ]
        : []),
    OWN_REPOS,
    '',
    `THE WORK: ${order.title}`,
    '',
    order.ask,
  ];
  if (order.change)
    out.push(
      '',
      'A CHANGE FROM THE OPERATOR, made after the work above was written. Where it disagrees with the work above, the change wins:',
      '',
      order.change,
    );
  if (order.replaces) {
    const kept = order.replaces.kept ? ` Its work was kept at ${order.replaces.kept}.` : '';
    out.push(
      '',
      order.replaces.useful
        ? `An earlier attempt at this ("${order.replaces.title}") stopped before it was finished.${kept} Read what it left if that helps, and carry the work on from there.`
        : `This takes the place of an earlier attempt ("${order.replaces.title}"), which was set aside because what is wanted changed.${kept} Start afresh: do not carry that attempt on, and do not build on what it left.`,
    );
  }
  if (order.skills && order.skills.length > 0)
    out.push(
      '',
      `BEFORE YOU START, read ${order.skills.length === 1 ? 'this skill' : 'these skills'} from Mycroft's library with the mycroft get_part tool, by name, and do the work the way ${order.skills.length === 1 ? 'it says' : 'they say'}: ${order.skills.join(', ')}. Where a skill tells you to ask the operator something, you cannot: decide what you can yourself, and hand back anything only the operator can settle as "needs_decision".`,
    );
  if (order.again) out.push('', AGAIN[order.again]);
  if (order.brief && (order.brief.summary || order.brief.wants)) {
    out.push('', 'WHAT THIS IS PART OF (background, not more work for you)');
    if (order.brief.summary) out.push(`- What the whole work is: ${order.brief.summary}`);
    if (order.brief.wants) out.push(`- What the operator wants from it: ${order.brief.wants}`);
    if (order.amendments.length > 0)
      out.push(
        '- What they changed along the way, oldest first:',
        ...order.amendments.map((a) => `  - ${a}`),
      );
  }
  // Given to every worker, whatever its piece. Its session's own rules carry it
  // too (instructions/assemble.ts), which a long conversation does not lose.
  out.push('', PLATFORM_RULE);
  if (standing) out.push('', ...standingSaid(standing));
  out.push(
    '',
    'HOW TO HAND IT BACK',
    '',
    '- When the work is done, call the mycroft report_result tool once, with kind "result": a summary of what you did in a sentence or two, and where what you made is (the files, with their full paths). Calling it is the last thing you do; your work is not seen until you have.',
    '- If you cannot finish, call report_result all the same, and say why: kind "blocked" when something outside your reach stops you, kind "error" when it failed, kind "needs_decision" when only the operator can settle something, with the question put plainly.',
    "- In a repo, commit your work on the thread's branch: the one already checked out in the worktree you were given. Leave nothing that belongs to the work uncommitted. Do not push, merge or open a pull request: Mycroft delivers it. Once you have handed the work back, Mycroft pushes the branch, opens the pull request, waits for its checks and has it reviewed.",
    '- Do not start other sessions or split the work into parts.',
    '- Something may reach you from Mycroft while you work, after one of your tool calls. It is the operator adding to this work: take it in and carry on.',
  );
  return out.join('\n');
}
