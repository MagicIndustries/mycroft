import type { AgentPurpose } from '@app/shared/agentSession/agentSession.constants.js';
import { PURPOSE_MARK, PURPOSE_MEANS, PURPOSE_ROLE } from '@app/shared/agentSession/purpose.js';
import { cn } from '../../lib/utils.js';

// What a thread or an agent is for, as a shape, a word and a colour: any one of
// the three is enough to read it by. Kinds of work that sit together share a
// colour; the shape tells them apart.
const TONE: Record<AgentPurpose, string> = {
  research: 'text-primary',
  plan: 'text-primary',
  build: 'text-success',
  test: 'text-success',
  review: 'text-warning',
  challenge: 'text-destructive',
  arbitrate: 'text-destructive',
  analyze: 'text-primary',
  introspect: 'text-warning',
  operate: 'text-warning',
  coordinate: 'text-muted-foreground',
};

/** Nothing at all for no purpose: a thing nobody has said the purpose of carries no mark. */
export function PurposeMark({
  purpose,
  word = true,
  agent = false,
  className,
}: {
  /** True on an agent: it is then named for what it is (adversary), not for the work (challenge). */
  agent?: boolean;
  purpose: AgentPurpose | null | undefined;
  /** False where there is only room for the shape; the word is still read out. */
  word?: boolean;
  className?: string;
}) {
  if (!purpose) return null;
  const name = agent ? PURPOSE_ROLE[purpose] : purpose;
  return (
    <span
      className={cn('shrink-0 whitespace-nowrap', TONE[purpose], className)}
      title={`${name}: ${PURPOSE_MEANS[purpose]}`}
    >
      <span aria-hidden="true">{PURPOSE_MARK[purpose]}</span>
      {word ? ` ${name}` : <span className="sr-only"> {name}</span>}
    </span>
  );
}
