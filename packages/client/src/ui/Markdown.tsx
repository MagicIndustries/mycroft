import hljs from 'highlight.js/lib/common';
import MarkdownIt from 'markdown-it';
import footnote from 'markdown-it-footnote';
import taskLists from 'markdown-it-task-lists';
import { useMemo, useState } from 'react';
import { linkText } from '@app/shared/gitLinks.js';
import { cn } from '../lib/utils.js';
import { LinkedText } from './GitLinks.js';

// Text shown as rendered markdown, in place, wherever a prompt or a reply
// appears. The renderer is the one the mdhatter builds share: markdown-it with
// tables, strikethrough and bare links (its own), task lists, footnotes, and
// highlighted code. Raw HTML in the text is never run: it is shown as text.
//
// The raw text is one click away: a small control appears at the corner of a
// rendered block when the pointer is over it, or when it is reached by the
// keyboard, and switches that block between rendered and raw.

const escapeHtml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function build(web: string | null): MarkdownIt {
  const md = new MarkdownIt({
    html: false,
    linkify: true,
    breaks: true,
    highlight: (code, lang) => {
      try {
        const html =
          lang && hljs.getLanguage(lang)
            ? hljs.highlight(code, { language: lang, ignoreIllegals: true }).value
            : escapeHtml(code);
        return `<pre class="hljs"><code>${html}</code></pre>`;
      } catch {
        return `<pre class="hljs"><code>${escapeHtml(code)}</code></pre>`;
      }
    },
  })
    .use(taskLists, { enabled: false })
    .use(footnote);

  // Every link opens on its own page; a pull request is drawn as a chip.
  const open = md.renderer.rules.link_open;
  md.renderer.rules.link_open = (tokens, idx, options, env, self) => {
    const token = tokens[idx];
    if (token) {
      token.attrSet('target', '_blank');
      token.attrSet('rel', 'noreferrer');
      if (/^https?:\/\/[\w.-]+\/[\w.-]+\/[\w.-]+\/pull\/\d+/.test(token.attrGet('href') ?? ''))
        token.attrJoin('class', 'md-pull');
    }
    return open ? open(tokens, idx, options, env, self) : self.renderToken(tokens, idx, options);
  };

  // A named commit ("commit 1a2b3c4") or a numbered pull request ("PR #12") in
  // plain text is linked to its page, when the repo the text is about is known.
  if (web)
    md.core.ruler.after('linkify', 'git_links', (state) => {
      for (const block of state.tokens) {
        if (block.type !== 'inline' || !block.children) continue;
        const out: typeof block.children = [];
        let inLink = 0;
        for (const child of block.children) {
          if (child.type === 'link_open') inLink += 1;
          if (child.type === 'link_close') inLink -= 1;
          if (child.type !== 'text' || inLink > 0) {
            out.push(child);
            continue;
          }
          for (const part of linkText(child.content, web)) {
            // A whole address is markdown-it's own business; only what needs the repo is added here.
            if (!part.href || part.kind === 'link') {
              const text = new state.Token('text', '', 0);
              text.content = part.text;
              out.push(text);
              continue;
            }
            const a = new state.Token('link_open', 'a', 1);
            a.attrSet('href', part.href);
            if (part.kind === 'commit') a.attrSet('class', 'md-commit');
            const text = new state.Token('text', '', 0);
            text.content = part.text;
            out.push(a, text, new state.Token('link_close', 'a', -1));
          }
        }
        block.children = out;
      }
    });
  return md;
}

// One renderer per repo address: building one is not free, and a thread's
// lines all share theirs.
const renderers = new Map<string, MarkdownIt>();
function rendererFor(web: string | null): MarkdownIt {
  const key = web ?? '';
  let md = renderers.get(key);
  if (!md) {
    md = build(web);
    renderers.set(key, md);
  }
  return md;
}

export type TextMode = 'markdown' | 'plain';

/**
 * `mode` is the view's setting; the control on the block overrides it for that
 * block alone. In plain mode the text is shown as typed, with its links.
 */
export function Markdown({
  text,
  web = null,
  mode,
  className,
}: {
  text: string;
  web?: string | null;
  mode: TextMode;
  className?: string;
}) {
  // What this one block shows, when the operator has switched it by hand.
  const [own, setOwn] = useState<TextMode | null>(null);
  const showing = own ?? mode;
  const html = useMemo(
    () => (showing === 'markdown' ? rendererFor(web).render(text) : ''),
    [showing, text, web],
  );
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
        className="absolute right-0 top-0 z-10 rounded border bg-background px-1 text-[10px] leading-4 text-muted-foreground opacity-0 hover:text-foreground focus-visible:opacity-100 group-hover/md:opacity-100"
      >
        {showing === 'markdown' ? 'raw' : 'rendered'}
      </button>
      {showing === 'markdown' ? (
        // The renderer escapes everything it is given (html is off), so what
        // it returns is its own markup only.
        // biome-ignore lint/security/noDangerouslySetInnerHtml: output of markdown-it with html disabled
        <div className="md" dangerouslySetInnerHTML={{ __html: html }} />
      ) : (
        <div className="whitespace-pre-wrap break-words">
          <LinkedText text={text} web={web} />
        </div>
      )}
    </div>
  );
}
