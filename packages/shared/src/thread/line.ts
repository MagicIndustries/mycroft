// What a line typed at the console's prompt means. One parser, shared by every
// place a line can come from (the console today, a terminal command later), so
// a prefix means the same thing everywhere.
//
//   plain text        a prompt: for the thread in focus, or a new thread
//   /now text         the same, said out loud
//   /new text         a new thread, even with one in focus
//   /note text        filed, nothing is started
//   /later text       queued on the thread, sent on with /go
//   /go               send the thread's oldest queued line now
//   /interrupt [text] stop what the thread's session is doing (its turn, or a
//                     job it is waiting on) and start it again on what is
//                     waiting for it, with this text first; alone, it hands
//                     over what is already waiting, or just stops it
//   /title text       rename the thread; alone, Mycroft names it again from
//                     the latest prompts in it, as if it had just split out
//   /pin  /unpin      keep the thread at the top of the list, or let it go;
//                     "/pin 2" puts it second among the pinned ones
//   /project name     say which project the thread works in
//   /model name       say which model the thread's next session starts on
//   /purpose word     say what the thread's work is for: research, plan,
//                     build, test, review, challenge, arbitrate, analyze,
//                     introspect, operate, coordinate, or the name of the agent that
//                     does it (coder, devops, adversary, ...); "none" takes it back
//   /split text       a new thread split out of the one in focus, which waits
//                     for it; alone, on a split thread, it makes it one the
//                     parent waits for
//   /aside text       the same, but the parent does not wait; alone likewise
//   /done  /reopen    close the thread, or open it again; "/done anyway"
//                     closes one that other threads were split out of and
//                     still waits on
//   /close            close the thread and every thread under it, ending
//                     their sessions; nothing is deleted, the history stays
//                     and /reopen opens a thread again
//   /stop             stop the thread and everything under it now: every
//                     session ends, its plan is held, nothing queued goes on.
//                     A line that is only "stop", "wait", "hold on" or "halt",
//                     or starts with one followed by a comma, full stop, dash
//                     or "!", is a /stop too ("stop, i need to edit that")
//   /clear            end the thread's session so the next line starts a new
//                     one that carries nothing over
//   /delete           remove the thread, everything under it and their
//                     history, once the operator confirms; "/delete yes" does
//                     it without asking
//   @name ...         address a thread by a word of its title, or its number;
//                     alone, it puts that thread in focus
//
// A slash word that is not in this list is left alone, so a prompt can still
// begin with a command meant for the session itself.

import type { ThreadRelation } from './thread.constants.js';

export type ParsedLine =
  | { do: 'prompt' | 'note' | 'later'; text: string; to: string | null; fresh: boolean }
  | { do: 'title' | 'project' | 'model' | 'purpose'; text: string; to: string | null }
  | { do: 'split'; text: string; to: string | null; relation: ThreadRelation }
  | { do: 'relate'; to: string | null; relation: ThreadRelation }
  | { do: 'done'; to: string | null; anyway: boolean }
  | { do: 'reopen' | 'go' | 'focus' | 'retitle' | 'unpin'; to: string | null }
  /** `at` counts from one; null puts it after the threads already pinned. */
  | { do: 'pin'; to: string | null; at: number | null }
  /** `text` is null for /interrupt alone. */
  | { do: 'interrupt'; to: string | null; text: string | null }
  | { do: 'stop' | 'clear' | 'close'; to: string | null }
  | { do: 'delete'; to: string | null; sure: boolean }
  | { do: 'error'; message: string };

const WITH_TEXT = new Set(['now', 'new', 'note', 'later', 'title', 'project', 'model', 'purpose']);
const ALONE = new Set(['reopen', 'go', 'unpin']);

// A line that means "stop" without the command (the operator, 2026-12-28:
// "stop, i need to edit that prompt" went to a session as a prompt and nine
// threads started anyway). Only the word alone or followed by punctuation:
// "stop using redux" is an instruction to the session, not a stop.
const STOP_WORDS = /^(stop|wait|hold on|halt)\s*(?:$|[,.!;:\u2014\u2013-])/i;

export function parseLine(raw: string): ParsedLine {
  let rest = raw.trim();
  let to: string | null = null;
  const address = /^@(\S+)\s*/.exec(rest);
  if (address?.[1]) {
    to = address[1];
    rest = rest.slice(address[0].length);
    if (rest === '') return { do: 'focus', to };
  }
  if (STOP_WORDS.test(rest)) return { do: 'stop', to };
  const command = /^\/([a-z]+)(?:\s+|$)/.exec(rest);
  const word = command?.[1];
  if (word === 'stop' || word === 'clear' || word === 'close') return { do: word, to };
  if (word === 'delete')
    return { do: 'delete', to, sure: rest.slice(command?.[0].length).trim() === 'yes' };
  if (word === 'done')
    return { do: 'done', to, anyway: rest.slice(command?.[0].length).trim() === 'anyway' };
  if (word === 'interrupt') {
    const text = rest.slice(command?.[0].length).trim();
    return { do: 'interrupt', to, text: text === '' ? null : text };
  }
  if (word && ALONE.has(word)) return { do: word as 'reopen' | 'go' | 'unpin', to };
  if (word === 'pin') {
    const place = rest.slice(command?.[0].length).trim();
    if (place === '') return { do: 'pin', to, at: null };
    if (!/^[1-9]\d*$/.test(place))
      return {
        do: 'error',
        message: '/pin takes a place in the pinned list, as a number, or nothing.',
      };
    return { do: 'pin', to, at: Number(place) };
  }
  if (word === 'title' && rest.slice(command?.[0].length).trim() === '')
    return { do: 'retitle', to };
  if (word === 'split' || word === 'aside') {
    const relation = word === 'split' ? 'blocking' : 'aside';
    const text = rest.slice(command?.[0].length).trim();
    return text === '' ? { do: 'relate', to, relation } : { do: 'split', text, to, relation };
  }
  if (word && WITH_TEXT.has(word)) {
    const text = rest.slice(command[0].length).trim();
    if (text === '') return { do: 'error', message: `/${word} needs some text after it.` };
    if (word === 'title' || word === 'project' || word === 'model' || word === 'purpose')
      return { do: word, text, to };
    if (word === 'note' || word === 'later') return { do: word, text, to, fresh: false };
    return { do: 'prompt', text, to, fresh: word === 'new' };
  }
  if (rest === '') return { do: 'error', message: 'Nothing to send.' };
  return { do: 'prompt', text: rest, to, fresh: false };
}

/** A stored entry, put back the way it was typed, for the prompt's history. */
export function asTyped(kind: 'prompt' | 'note' | 'later', body: string): string {
  return kind === 'prompt' ? body : `/${kind} ${body}`;
}
