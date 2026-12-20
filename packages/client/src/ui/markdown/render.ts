import DOMPurify from 'dompurify';
import MarkdownIt from 'markdown-it';
import type StateBlock from 'markdown-it/lib/rules_block/state_block.mjs';
import type StateInline from 'markdown-it/lib/rules_inline/state_inline.mjs';
import attrs from 'markdown-it-attrs';
import deflist from 'markdown-it-deflist';
import footnote from 'markdown-it-footnote';
import mark from 'markdown-it-mark';
import sub from 'markdown-it-sub';
import sup from 'markdown-it-sup';
import taskLists from 'markdown-it-task-lists';
import { linkText } from '@app/shared/gitLinks.js';
import { highlight } from './highlight.js';
import { isPath, splitPaths } from '@app/shared/thread/paths.js';

// Markdown to HTML, with the options mdhatter renders with (its
// src/lib/markdown.ts): raw HTML, bare links, smart quotes and dashes,
// footnotes, definition lists, ==mark==, sub~script~ and super^script^,
// {.class #id} attributes, task lists, $maths$ and $$maths$$, fenced code with
// its language named, mermaid fences, tables that scroll in their own box, and
// a ¶ link on every heading.
//
// Three things differ, each because of where this text comes from:
//  - What is rendered was written by an agent, often from pages it has read,
//    and this page can act on the operator's behalf. So the HTML is cleaned
//    before it is shown: scripts, styles, forms and event handlers are removed.
//    mdhatter shows files the reader opened themselves and does not clean them.
//  - A task's checkbox cannot be ticked: the text is a record, not a file.
//  - A line the operator typed keeps its line breaks (`breaks`); mdhatter joins
//    the lines of a paragraph, and so does this for everything else.

const escapeHtml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/**
 * The source of a formula or a diagram, as it is carried on its placeholder.
 * It is percent-encoded because the cleaner drops any attribute whose value
 * holds `-->`, which is how a mermaid arrow is written. `unpacked` reads it back.
 */
const packed = (source: string) => encodeURIComponent(source);
export const unpacked = (value: string | undefined) => {
  try {
    return decodeURIComponent(value ?? '');
  } catch {
    return value ?? '';
  }
};

/** Inline maths: `$…$`, with no space just inside, so "$5 and $10" is left alone. */
function mathInline(state: StateInline, silent: boolean): boolean {
  if (state.src[state.pos] !== '$') return false;
  if (state.pos > 0 && state.src[state.pos - 1] === '\\') return false;
  const start = state.pos + 1;
  if (start >= state.posMax) return false;
  if (/\s/.test(state.src[start] ?? '')) return false;

  let end = -1;
  for (let i = start; i < state.posMax; i++) {
    if (state.src[i] === '\\') {
      i++;
      continue;
    }
    if (state.src[i] === '$' && !/\s/.test(state.src[i - 1] ?? '')) {
      end = i;
      break;
    }
  }
  if (end < 0) return false;
  const content = state.src.slice(start, end);
  if (!content.trim()) return false;

  if (!silent) {
    const token = state.push('math_inline', 'math', 0);
    token.content = content;
    token.markup = '$';
  }
  state.pos = end + 1;
  return true;
}

/** Block maths: `$$` on its own line, closed by `$$`; or `$$ x = 1 $$` on one line. */
function mathBlock(state: StateBlock, startLine: number, endLine: number, silent: boolean) {
  const begin = (state.bMarks[startLine] ?? 0) + (state.tShift[startLine] ?? 0);
  const max = state.eMarks[startLine] ?? 0;
  if (begin + 2 > max) return false;
  if (state.src.slice(begin, begin + 2) !== '$$') return false;

  const firstLineTail = state.src.slice(begin + 2, max).trim();
  let line = startLine;
  let content = '';
  if (firstLineTail.endsWith('$$') && firstLineTail.length > 2) {
    content = firstLineTail.slice(0, -2).trim();
  } else {
    const body: string[] = [];
    if (firstLineTail) body.push(firstLineTail);
    let closed = false;
    while (++line < endLine) {
      const from = (state.bMarks[line] ?? 0) + (state.tShift[line] ?? 0);
      const text = state.src.slice(from, state.eMarks[line] ?? 0);
      if (text.trim() === '$$') {
        closed = true;
        break;
      }
      body.push(text);
    }
    if (!closed) return false;
    content = body.join('\n').trim();
  }
  if (silent) return true;

  const token = state.push('math_block', 'math', 0);
  token.block = true;
  token.content = content;
  token.markup = '$$';
  token.map = [startLine, line + 1];
  state.line = line + 1;
  return true;
}

function slugify(text: string): string {
  return (
    text
      .toLowerCase()
      .trim()
      .replace(/[^\p{L}\p{N}\s-]/gu, '')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-') || 'section'
  );
}

// The endings a bare address may have (see where it is used). Common file
// suffixes that are also countries or zones (md, sh, rs, py, io, ai) are left
// out on purpose.
const BARE_LINK_ENDINGS = ['com', 'org', 'net', 'edu', 'gov', 'info', 'dev', 'app', 'au', 'uk'];

const PATH_HINT = 'Hold ⌘ and click to open it; ⇧⌘ and click to show it in the Finder';

function build(web: string | null, breaks: boolean): MarkdownIt {
  const md = new MarkdownIt({
    html: true,
    linkify: true,
    breaks,
    typographer: true,
    quotes: '“”‘’',
  })
    .use(footnote)
    .use(deflist)
    .use(mark)
    .use(sub)
    .use(sup)
    .use(attrs, { allowedAttributes: ['id', 'class', 'title', 'width', 'height'] })
    .use(taskLists, { enabled: false, label: true, labelAfter: false });

  // A bare address becomes a link only when it ends in one of these. Left to
  // itself the linker takes any two letters as a country, so `layout-note.md`,
  // `run.sh` and `main.rs` all became links that went nowhere. An address with
  // its scheme written out (https://…) is always a link.
  md.linkify.tlds(BARE_LINK_ENDINGS, false);

  md.inline.ruler.after('escape', 'math_inline', mathInline);
  md.block.ruler.after('blockquote', 'math_block', mathBlock, {
    alt: ['paragraph', 'reference', 'blockquote', 'list'],
  });

  // Maths and diagrams are left as placeholders here and filled in once the
  // block is on the page (math.ts, mermaid.ts).
  md.renderer.rules.math_inline = (tokens, idx) =>
    `<span class="math-node" data-math-inline="${packed(tokens[idx]?.content ?? '')}"></span>`;
  md.renderer.rules.math_block = (tokens, idx) =>
    `<div class="math-node" data-math-block="${packed(tokens[idx]?.content ?? '')}"></div>`;

  md.renderer.rules.fence = (tokens, idx) => {
    const token = tokens[idx];
    const lang = (token?.info ?? '').trim().split(/\s+/)[0] ?? '';
    const code = token?.content ?? '';
    if (lang.toLowerCase() === 'mermaid')
      return `<div class="mermaid-block is-pending" data-mermaid="${packed(code)}">rendering diagram…</div>`;
    const body = (lang ? highlight(code, lang) : null) ?? escapeHtml(code);
    const tag = lang ? `<span class="code-lang">${escapeHtml(lang)}</span>` : '';
    const cls = lang ? ` class="language-${escapeHtml(lang)}"` : '';
    return `<div class="code-block">${tag}<pre><code${cls}>${body}</code></pre></div>`;
  };

  md.renderer.rules.table_open = () => '<div class="table-scroll"><table>';
  md.renderer.rules.table_close = () => '</table></div>';

  md.renderer.rules.heading_close = (tokens, idx) => {
    const token = tokens[idx];
    const slug = (token?.meta as { slug?: string } | null)?.slug;
    const anchor = slug
      ? `<a class="heading-anchor" href="#${slug}" aria-hidden="true" tabindex="-1">¶</a>`
      : '';
    return `${anchor}</${token?.tag ?? 'h1'}>\n`;
  };

  // Mycroft's own: a link to another page opens on its own page, and a pull
  // request is drawn as a chip.
  const open = md.renderer.rules.link_open;
  md.renderer.rules.link_open = (tokens, idx, options, env, self) => {
    const token = tokens[idx];
    const href = token?.attrGet('href') ?? '';
    if (token && !href.startsWith('#')) {
      token.attrSet('target', '_blank');
      token.attrSet('rel', 'noopener noreferrer');
      if (/^https?:\/\/[\w.-]+\/[\w.-]+\/[\w.-]+\/pull\/\d+/.test(href))
        token.attrJoin('class', 'md-pull');
    }
    return open ? open(tokens, idx, options, env, self) : self.renderToken(tokens, idx, options);
  };

  // A file path in plain text is a link the console can act on: held with the
  // command key and clicked, it is opened on the machine (see Markdown.tsx).
  // It carries the path as written; where it leads is worked out when clicked.
  md.core.ruler.after('linkify', 'path_links', (state) => {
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
        for (const part of splitPaths(child.content)) {
          const text = new state.Token('text', '', 0);
          text.content = part.text;
          if (!part.path) {
            out.push(text);
            continue;
          }
          const a = new state.Token('link_open', 'a', 1);
          a.attrSet('href', '#');
          a.attrSet('class', 'md-path');
          a.attrSet('data-path', part.path);
          a.attrSet('title', PATH_HINT);
          out.push(a, text, new state.Token('link_close', 'a', -1));
        }
      }
      block.children = out;
    }
  });
  // The same for a path written as code, which is how sessions mostly write one.
  const code = md.renderer.rules.code_inline;
  md.renderer.rules.code_inline = (tokens, idx, options, env, self) => {
    const token = tokens[idx];
    const drawn = code
      ? code(tokens, idx, options, env, self)
      : self.renderToken(tokens, idx, options);
    if (!token || !isPath(token.content)) return drawn;
    const path = md.utils.escapeHtml(token.content.trim());
    return `<a href="#" class="md-path" data-path="${path}" title="${PATH_HINT}">${drawn}</a>`;
  };

  // Mycroft's own: a named commit ("commit 1a2b3c4") or a numbered pull request
  // ("PR #12") in plain text is linked to its page, when the repo is known.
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

// One renderer per repo address and line-break setting: building one is not
// free, and a thread's lines all share theirs.
const renderers = new Map<string, MarkdownIt>();
function rendererFor(web: string | null, breaks: boolean): MarkdownIt {
  const key = `${breaks ? 'b' : '-'} ${web ?? ''}`;
  let md = renderers.get(key);
  if (!md) {
    md = build(web, breaks);
    renderers.set(key, md);
  }
  return md;
}

// What is taken out of the HTML before it is shown. Scripts, frames and event
// handlers go by the cleaner's own rules; these go as well, because each could
// be used to draw something over the console or to pass for one of its controls.
const CLEAN = {
  FORBID_TAGS: ['style', 'form', 'button', 'textarea', 'select', 'option', 'dialog', 'link'],
  FORBID_ATTR: ['style', 'srcset', 'action', 'formaction', 'name'],
  ADD_ATTR: ['target'],
};

export interface Rendered {
  html: string;
  hasMermaid: boolean;
  hasMath: boolean;
}

export function renderMarkdown(
  source: string,
  options: { web?: string | null; breaks?: boolean } = {},
): Rendered {
  const md = rendererFor(options.web ?? null, options.breaks ?? false);
  const env = {};
  const tokens = md.parse(source, env);

  // Each heading gets a slug, unique within this text, for its ¶ link.
  const seen = new Map<string, number>();
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    if (token?.type !== 'heading_open') continue;
    const base = slugify(tokens[i + 1]?.content ?? '');
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    const slug = count === 0 ? base : `${base}-${count}`;
    token.attrSet('id', slug);
    const close = tokens[i + 2];
    if (close?.type === 'heading_close') close.meta = { ...(close.meta ?? {}), slug };
  }

  const html = DOMPurify.sanitize(md.renderer.render(tokens, md.options, env), CLEAN);
  return {
    html,
    hasMermaid: html.includes('data-mermaid='),
    hasMath: html.includes('class="math-node"'),
  };
}
