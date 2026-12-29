import type { QuestionView } from '@app/shared/operatorQuestion/question.js';
import type { NeedsYouItem, ThreadCard } from '@app/shared/thread/threadConsole.js';

// The one list of everything waiting on the operator (their ask, 2026-12-22):
// every need of every thread that needs them, every open question, a thread
// held on them for any other reason, and Mycroft's notices that belong to no
// thread. Oldest wait first. Pure: the rows are read elsewhere.

export interface OpenQuestion {
  thread_id: number | null;
  createdAt: Date;
  view: QuestionView;
}

export interface OpenNotice {
  id: number;
  title: string;
  body: string;
  createdAt: Date;
}

type Card = Pick<
  ThreadCard,
  'id' | 'title' | 'state' | 'needs' | 'blocked' | 'attention' | 'parent_id' | 'activeAt'
> &
  // In a thread Mycroft's core speaks for, whatever waits on the operator is Mycroft's own ask.
  Partial<Pick<ThreadCard, 'core'>>;

export function needsList(
  cards: Card[],
  questions: OpenQuestion[],
  notices: OpenNotice[],
): NeedsYouItem[] {
  const items: NeedsYouItem[] = [];
  const listed = new Map(cards.map((c) => [c.id, c]));
  // A question is shown once, in the thread that asked it.
  const shown = new Set<number>();
  for (const q of questions) {
    const home = q.thread_id === null ? undefined : listed.get(q.thread_id);
    if (!home) continue;
    shown.add(home.id);
    items.push({
      key: `q${q.view.id}`,
      kind: 'question',
      thread_id: home.id,
      title: home.title,
      reason: home.core
        ? 'Mycroft asks you'
        : q.view.blocking
          ? 'Asks you, and waits for the answer'
          : 'Asks you',
      detail: q.view.question,
      since: q.createdAt,
      need: null,
      question: q.view,
      notice_id: null,
    });
  }
  // The threads whose child asked something: the child's card already shows it.
  const askedBelow = new Set(
    questions.flatMap((q) => {
      const own = q.thread_id === null ? undefined : listed.get(q.thread_id);
      return own?.parent_id != null ? [own.parent_id] : [];
    }),
  );
  for (const card of cards) {
    if (card.state !== 'needs_you') continue;
    for (const need of card.needs) {
      items.push({
        key: `n${need.key}`,
        kind: 'need',
        thread_id: card.id,
        title: card.title,
        reason: need.reason,
        detail: need.detail,
        since: need.since,
        need,
        question: null,
        notice_id: null,
      });
      shown.add(card.id);
    }
    if (shown.has(card.id) || card.blocked === null) continue;
    // Only an open question below holds it, and that is listed in its own thread.
    if (askedBelow.has(card.id) && card.attention === null && card.blocked.startsWith('Asks you'))
      continue;
    items.push({
      key: `h${card.id}`,
      kind: 'held',
      thread_id: card.id,
      title: card.title,
      reason:
        card.attention !== null
          ? 'Mycroft wants you to look at this'
          : card.core
            ? 'Mycroft asks you'
            : 'Waiting for you',
      detail: card.blocked,
      since: card.activeAt,
      need: null,
      question: null,
      notice_id: null,
    });
  }
  for (const notice of notices)
    items.push({
      key: `m${notice.id}`,
      kind: 'notice',
      thread_id: null,
      title: notice.title,
      reason: 'From Mycroft',
      detail: notice.body,
      since: notice.createdAt,
      need: null,
      question: null,
      notice_id: notice.id,
    });
  return items.sort((a, b) => new Date(a.since).getTime() - new Date(b.since).getTime());
}
