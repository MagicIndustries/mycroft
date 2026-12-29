// A session that has grown too long is not restarted with its whole
// conversation: a fresh session takes over the thread, and is handed what it
// needs to carry on. The handover is put together here from what Mycroft
// already has on record, with no model call: what the thread is for, what the
// operator asked in it, where the last session left off, the state of its
// branch, the threads it split out, questions still open, decisions that
// apply, and the messages that were waiting. The old session's own record
// stays on disk, and the new session is told where, so detail left out here
// can be looked up rather than lost.
//
// Pure, so what a fresh session is told can be read and tested without a
// database.

// DISPLAY CHOICES, not measured: how much of each part is kept. The aim is a
// handover of a few thousand tokens, a small fraction of the conversation it
// replaces (150k or more). Replace them once replacements show what the new
// sessions went looking for in the old record.
const ASK_KEPT = 2_000;
const PROMPT_KEPT = 600;
const PROMPTS_KEPT = 8;
const LAST_SAID_KEPT = 4_000;
const CHILD_SAID_KEPT = 300;
const DECISIONS_KEPT = 12;

export interface PackFacts {
  thread: { title: string; purpose: string | null };
  /** The session being replaced. */
  replaced: { title: string; contextTokens: number; limitName: string; limitAmount: number };
  /** Where the replaced session's conversation is kept, and its own predecessors', newest first. */
  records: string[];
  /** What the operator typed in the thread, oldest first. */
  asks: string[];
  /** The replaced session's own last words, and its last progress line. */
  lastSaid: string | null;
  note: string | null;
  /** Git, for each repo in the thread's folder. */
  repos: { name: string; branch: string | null; commits: string[]; uncommitted: number | null }[];
  /** Threads split out of this one. */
  children: { title: string; open: boolean; waitedOn: boolean; said: string | null }[];
  /**
   * Questions to the operator still unanswered, and those answered. An open
   * one becomes the new session's own when it is heard from (bridge takeOver):
   * the operator's answer goes to it, and it is told so here.
   */
  questions: { id?: number; question: string; answer: string | null }[];
  decisions: { title: string; decision: string }[];
  /** Messages that were waiting for the replaced session and never reached it: handed to the new one. */
  waiting?: number;
}

const clip = (text: string, max: number) =>
  text.length <= max
    ? text
    : `${text.slice(0, max).trimEnd()} [… cut; the full text is in the earlier record]`;

const k = (n: number) => `${Math.round(n / 1000)}k`;

/** The part of a fresh session's opening prompt that hands the thread over. */
export function renderPack(facts: PackFacts): string {
  const { replaced } = facts;
  const out: string[] = [
    `## Handover: you are taking over this thread from an earlier session`,
    '',
    `This thread, "${facts.thread.title}"${facts.thread.purpose ? ` (${facts.thread.purpose})` : ''}, was worked on by the session ${replaced.title}. Its conversation had grown to ${k(replaced.contextTokens)} tokens, past the limit "${replaced.limitName}" (${k(replaced.limitAmount)}), so Mycroft started you fresh instead of restarting it. You carry on its work. Nothing has been lost: what follows is the state of things, and its whole conversation is kept on disk.`,
    '',
    // Said plainly, so the new session does not explain the change wrongly:
    // on thread 194 (2026-12-27) one told the operator "the previous session
    // filled up before answering", when the message had never reached it.
    `The only reason you were started is the size of that conversation. The earlier session finished its last turn normally; it did not fail, and it was not cut off part way through an answer.${(facts.waiting ?? 0) > 0 ? ` ${facts.waiting === 1 ? 'One message' : `${facts.waiting} messages`} waiting for it never reached it, and ${facts.waiting === 1 ? 'it is' : 'they are'} handed to you now: new to both of you, so answer ${facts.waiting === 1 ? 'it' : 'them'} as the operator's latest words. Do not tell the operator the earlier session ran out of room before answering, or that anything was lost.` : ''} There is no need to mention the change to the operator unless they ask.`,
    '',
  ];

  if (facts.records.length > 0)
    out.push(
      `The earlier conversation, as JSON lines (newest first): ${facts.records.join(', ')}. Do not read it whole. When you need a detail that is not below (an exact error, a file it looked at, a decision it reasoned through), search it with grep for a word you expect, and read only the lines around what you find.`,
      '',
    );

  if (facts.asks.length > 0) {
    const [first, ...rest] = facts.asks;
    out.push(
      '### What the operator asked in this thread',
      '',
      `First: ${clip(first ?? '', ASK_KEPT)}`,
    );
    const later = rest.slice(-PROMPTS_KEPT);
    if (rest.length > later.length)
      out.push(`(${rest.length - later.length} earlier asks left out; they are in the record.)`);
    for (const ask of later) out.push(`- ${clip(ask, PROMPT_KEPT)}`);
    out.push('');
  }

  if (facts.lastSaid || facts.note) {
    out.push('### Where the earlier session left off', '');
    if (facts.note) out.push(`Its last progress line: ${facts.note}`, '');
    if (facts.lastSaid) out.push('Its last words:', '', clip(facts.lastSaid, LAST_SAID_KEPT), '');
  }

  if (facts.repos.length > 0) {
    out.push('### The work on disk', '');
    for (const repo of facts.repos)
      out.push(
        `- ${repo.name}: on ${repo.branch ?? 'no branch'}${repo.uncommitted ? `, ${repo.uncommitted} file(s) changed and not committed` : ''}${repo.commits.length > 0 ? `; its commits so far, newest first: ${repo.commits.join('; ')}` : '; no commits yet'}.`,
      );
    out.push('Check the state yourself with git before you build on it.', '');
  }

  if (facts.children.length > 0) {
    out.push('### Threads split out of this one', '');
    for (const child of facts.children)
      out.push(
        `- "${child.title}": ${child.open ? 'still open' : 'closed'}${child.waitedOn ? ', this thread waits on it' : ''}${child.said ? `. Last said: ${clip(child.said, CHILD_SAID_KEPT)}` : ''}`,
      );
    out.push('');
  }

  const open = facts.questions.filter((q) => q.answer === null);
  const answered = facts.questions.filter((q) => q.answer !== null);
  if (open.length > 0) {
    out.push(
      '### Questions still waiting on the operator: yours now',
      '',
      'The earlier session asked these and they are not answered. They are yours from here: the operator sees them as waiting on you, and an answer, by card or typed in the thread, comes to you. Do not ask them again. If your work settles one, or it no longer matters, say so plainly in your reply, and Mycroft closes it.',
      '',
    );
    for (const q of open)
      out.push(
        `- ${q.id !== undefined ? `(question ${q.id}) ` : ''}${clip(q.question, PROMPT_KEPT)}`,
      );
    out.push('');
  }
  if (answered.length > 0) {
    out.push('### Questions the operator answered', '');
    for (const q of answered) out.push(`- ${q.question} Answer: ${q.answer}`);
    out.push('');
  }

  if (facts.decisions.length > 0) {
    const kept = facts.decisions.slice(0, DECISIONS_KEPT);
    out.push('### Decisions that apply here', '');
    for (const d of kept) out.push(`- ${d.title}: ${clip(d.decision, PROMPT_KEPT)}`);
    if (facts.decisions.length > kept.length)
      out.push(`(${facts.decisions.length - kept.length} more: ask Mycroft with list_decisions.)`);
    out.push('');
  }

  return out.join('\n');
}
