import { branchUrl, commitUrl, linkText } from '@app/shared/gitLinks.js';
import { cn } from '../lib/utils.js';

// Commits, branches and pull requests as links to their pages on the web.
// Each falls back to plain text when the repo's web address is not known, so a
// screen can use them without checking.

const OUT = { target: '_blank', rel: 'noreferrer' } as const;

/** A commit by its hash, shortened for reading, linked to its page. */
export function CommitLink({
  web,
  sha,
  className,
}: {
  web: string | null | undefined;
  sha: string;
  className?: string;
}) {
  const short = sha.slice(0, 8);
  return web ? (
    <a
      href={commitUrl(web, sha)}
      {...OUT}
      className={cn('font-mono underline', className)}
      title={`Commit ${sha} on the web`}
    >
      {short}
    </a>
  ) : (
    <span className={cn('font-mono', className)}>{short}</span>
  );
}

/** A branch by name, linked to its page. */
export function BranchLink({
  web,
  branch,
  className,
}: {
  web: string | null | undefined;
  branch: string;
  className?: string;
}) {
  return web ? (
    <a
      href={branchUrl(web, branch)}
      {...OUT}
      className={cn('underline', className)}
      title={`Branch ${branch} on the web`}
    >
      {branch}
    </a>
  ) : (
    <span className={className}>{branch}</span>
  );
}

/**
 * Text with what it names made into links: whole web addresses always, and a
 * named commit or numbered pull request when the repo it is about is known. A
 * pull request is drawn as a chip, since it is something the work produced.
 */
export function LinkedText({ text, web = null }: { text: string; web?: string | null }) {
  const parts = linkText(text, web);
  if (parts.length === 1 && !parts[0]?.href) return <>{text}</>;
  return (
    <>
      {parts.map((part, index) =>
        part.href ? (
          <a
            // Parts never reorder: the text is fixed once it is on record.
            // biome-ignore lint/suspicious/noArrayIndexKey: stable by construction
            key={index}
            href={part.href}
            {...OUT}
            className={
              part.kind === 'pull'
                ? 'rounded border border-primary/60 px-1 text-primary no-underline hover:underline'
                : cn('underline', part.kind === 'commit' && 'font-mono')
            }
            title={part.kind === 'pull' ? `Pull request ${part.text} on the web` : part.href}
          >
            {part.kind === 'pull' ? `⇄ ${part.text}` : part.text}
          </a>
        ) : (
          // biome-ignore lint/suspicious/noArrayIndexKey: stable by construction
          <span key={index}>{part.text}</span>
        ),
      )}
    </>
  );
}
