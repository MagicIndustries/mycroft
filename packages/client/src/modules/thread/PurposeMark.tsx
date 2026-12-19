import type { AgentPurpose } from '@app/shared/agentSession/agentSession.constants.js';
import { PURPOSE_MARK, PURPOSE_MEANS } from '@app/shared/agentSession/purpose.js';
import { cn } from '../../lib/utils.js';

// What a thread or an agent is for, as a shape, a word and a colour: any one of
// the three is enough to read it by. Finding out and planning share a colour,
// as do making and checking, and breaking and ruling; the shape tells each pair
// apart.
const TONE: Record<AgentPurpose, string> = {
  research: 'text-primary',
  plan: 'text-primary',
  build: 'text-success',
  test: 'text-success',
  review: 'text-warning',
  attack: 'text-destructive',
  judge: 'text-destructive',
  coordinate: 'text-muted-foreground',
};

/** Nothing at all for no purpose: a thing nobody has said the purpose of carries no mark. */
export function PurposeMark({
  purpose,
  word = true,
  className,
}: {
  purpose: AgentPurpose | null | undefined;
  /** False where there is only room for the shape; the word is still read out. */
  word?: boolean;
  className?: string;
}) {
  if (!purpose) return null;
  return (
    <span
      className={cn('shrink-0 whitespace-nowrap', TONE[purpose], className)}
      title={`${purpose}: ${PURPOSE_MEANS[purpose]}`}
    >
      <span aria-hidden="true">{PURPOSE_MARK[purpose]}</span>
      {word ? ` ${purpose}` : <span className="sr-only"> {purpose}</span>}
    </span>
  );
}
