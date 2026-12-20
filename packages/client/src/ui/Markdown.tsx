import { type MouseEvent, useEffect, useMemo, useRef, useState } from 'react';
import { cn } from '../lib/utils.js';
import { LinkedText } from './GitLinks.js';
import { renderAllMath } from './markdown/math.js';
import { renderAllDiagrams } from './markdown/mermaid.js';
import { renderMarkdown } from './markdown/render.js';
import './markdown/markdown.css';
import { scrollParent, scrollWithin } from './scrollFollow.js';
import { usePathOpener } from './pathOpener.js';

// Text shown as rendered markdown, in place, wherever a prompt or a reply
// appears. It is rendered the way mdhatter renders a document: the same
// options, the same extensions, the same colours (ui/markdown/render.ts says
// what differs and why). Maths and diagrams are filled in once the block is on
// the page, as mdhatter does, so neither library is loaded until one is needed.
//
// The raw text is one click away: a small control appears at the corner of a
// rendered block when the pointer is over it, or when it is reached by the
// keyboard, and switches that block between rendered and raw.

export type TextMode = 'markdown' | 'plain';

/**
 * `mode` is the view's setting; the control on the block overrides it for that
 * block alone. In plain mode the text is shown as typed, with its links.
 * `breaks` keeps the line breaks of a line somebody typed.
 */
export function Markdown({
  text,
  web = null,
  mode,
  breaks = false,
  className,
}: {
  text: string;
  web?: string | null;
  mode: TextMode;
  breaks?: boolean;
  className?: string;
}) {
  // What this one block shows, when the operator has switched it by hand.
  const [own, setOwn] = useState<TextMode | null>(null);
  const showing = own ?? mode;
  const rendered = useMemo(
    () => (showing === 'markdown' ? renderMarkdown(text, { web, breaks }) : null),
    [showing, text, web, breaks],
  );
  const body = useRef<HTMLDivElement>(null);
  const openPath = usePathOpener();

  // Maths, then diagrams, drawn into the placeholders the renderer left.
  useEffect(() => {
    const el = body.current;
    if (!el || !rendered || (!rendered.hasMath && !rendered.hasMermaid)) return;
    let stale = false;
    let dispose = () => {};
    void (async () => {
      if (rendered.hasMath) await renderAllMath(el, () => stale);
      if (stale || !rendered.hasMermaid) return;
      dispose = renderAllDiagrams(el, () => stale, {
        lazy: typeof IntersectionObserver !== 'undefined',
      });
    })();
    return () => {
      stale = true;
      dispose();
    };
  }, [rendered]);

  // A link to a place in this same text (a heading's ¶, a footnote) moves to
  // it within this block: another block may have a heading of the same name.
  const onClick = (event: MouseEvent<HTMLDivElement>) => {
    const link = (event.target as HTMLElement).closest('a');
    // A file path: it never moves the page. With the command key held it is
    // opened on the machine, or shown in the Finder with shift as well.
    const path = link?.getAttribute('data-path');
    if (path) {
      event.preventDefault();
      if (event.metaKey || event.ctrlKey) openPath?.(path, { reveal: event.shiftKey });
      return;
    }
    const href = link?.getAttribute('href');
    if (!href?.startsWith('#')) return;
    event.preventDefault();
    if (href.length < 2) return;
    const heading = body.current?.querySelector<HTMLElement>(
      `#${CSS.escape(decodeURIComponent(href.slice(1)))}`,
    );
    // Only the box this text sits in is scrolled, never the page around it.
    if (heading) scrollWithin(scrollParent(heading), heading, 'start');
  };

  return (
    <div className={cn('group/md relative', className)}>
      <button
        type="button"
        onClick={() => setOwn(showing === 'markdown' ? 'plain' : 'markdown')}
        title={
          showing === 'markdown'
            ? 'Show the raw text of this block'
            : 'Show this block as rendered markdown'
        }
        className="absolute right-1 top-1 z-10 rounded border bg-background px-1 text-[10px] leading-4 text-muted-foreground opacity-0 hover:text-foreground focus-visible:opacity-100 group-hover/md:opacity-100"
      >
        {showing === 'markdown' ? 'raw' : 'rendered'}
      </button>
      {rendered ? (
        // biome-ignore lint/a11y/noStaticElementInteractions: the click is on the links inside, which are reachable by keyboard themselves
        // biome-ignore lint/a11y/useKeyWithClickEvents: as above
        <div
          ref={body}
          className="md"
          onClick={onClick}
          // What the renderer returns has been cleaned (render.ts): no scripts,
          // styles, forms or event handlers survive it.
          // biome-ignore lint/security/noDangerouslySetInnerHtml: sanitised output of render.ts
          dangerouslySetInnerHTML={{ __html: rendered.html }}
        />
      ) : (
        <div className="whitespace-pre-wrap break-words">
          <LinkedText text={text} web={web} />
        </div>
      )}
    </div>
  );
}
