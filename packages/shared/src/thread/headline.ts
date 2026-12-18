// The projects a thread belongs to, as a card shows them, and which one is
// its headline. Pure.

export const THREAD_GROUPING = ['state', 'project', 'node'] as const;
export type ThreadGrouping = (typeof THREAD_GROUPING)[number];

export interface CardLink {
  project_id: number;
  name: string;
  /** repo, area or initiative. */
  kind: string;
  /** How the link was made: named in the prompt, inherited, said by the operator, and so on. */
  how: string;
}

// A link made because the thread belongs to something under it says less than
// one made about the thread itself, so it comes last.
const direct = (link: CardLink) => (link.how === 'parent' ? 1 : 0);

/**
 * The body of work a thread is filed under, as its card's headline: the
 * initiative it belongs to; with none, the area; with neither, nothing, and
 * the card falls back to its repo project. Among several, one linked to the
 * thread itself comes before one it only inherited.
 */
export function headlineOf(links: CardLink[]): string | null {
  for (const kind of ['initiative', 'area'])
    for (const link of [...links].sort((a, b) => direct(a) - direct(b)))
      if (link.kind === kind) return link.name;
  return null;
}

const HOW: Record<string, string> = {
  prompt: 'named in what you typed',
  area: 'the one area that holds every repo named',
  parent: 'through a project or thread it belongs to',
  repo: 'a session brought the repo in',
  commits: 'work was committed there',
  operator: 'you said so',
  model: 'a guess by a model',
};
/** How a link was made, in words. */
export const howWords = (how: string): string => HOW[how] ?? how;
