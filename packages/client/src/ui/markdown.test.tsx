// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Markdown } from './Markdown.js';
import { renderMarkdown, unpacked } from './markdown/render.js';

afterEach(cleanup);

const WEB = 'https://github.com/MagicIndustries/mycroft';

describe('Markdown', () => {
  it('renders headings, emphasis, lists and tables in place', () => {
    const { container } = render(
      <Markdown
        mode="markdown"
        text={'## Plan\n\n**Bold** and `code`\n\n- one\n- two\n\n| a | b |\n|---|---|\n| 1 | 2 |'}
      />,
    );
    expect(container.querySelector('h2')?.textContent).toContain('Plan');
    expect(container.querySelector('strong')?.textContent).toBe('Bold');
    expect(container.querySelectorAll('li')).toHaveLength(2);
    expect(container.querySelector('.table-scroll table td')?.textContent).toBe('1');
  });

  it('links a pull request as a chip, and a named commit when the repo is known', () => {
    const { container } = render(
      <Markdown
        mode="markdown"
        web={WEB}
        text={`See ${WEB}/pull/12, settled in commit 1a2b3c4d.`}
      />,
    );
    const links = [...container.querySelectorAll('a')];
    expect(links[0]?.className).toContain('md-pull');
    expect(links[0]?.getAttribute('target')).toBe('_blank');
    expect(links[1]?.getAttribute('href')).toBe(`${WEB}/commit/1a2b3c4d`);
  });

  it('shows the text as typed in plain mode', () => {
    const { container } = render(<Markdown mode="plain" text={'## Plan\n**Bold**'} />);
    expect(container.querySelector('h2')).toBeNull();
    expect(container.textContent).toContain('## Plan');
  });

  it('switches one block between rendered and raw from its own control', () => {
    const { container } = render(<Markdown mode="markdown" text={'## Plan'} />);
    expect(container.querySelector('h2')).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'raw' }));
    expect(container.querySelector('h2')).toBeNull();
    expect(container.textContent).toContain('## Plan');
    fireEvent.click(screen.getByRole('button', { name: 'rendered' }));
    expect(container.querySelector('h2')).not.toBeNull();
  });
});

// The options mdhatter renders with, one case each.
describe('renderMarkdown, as mdhatter renders', () => {
  const html = (text: string, breaks = false) => renderMarkdown(text, { breaks }).html;

  it('marks, subscripts, superscripts and strikes through', () => {
    const out = html('==lit== H~2~O x^2^ ~~gone~~');
    expect(out).toContain('<mark>lit</mark>');
    expect(out).toContain('<sub>2</sub>');
    expect(out).toContain('<sup>2</sup>');
    expect(out).toContain('<s>gone</s>');
  });

  it('sets quotes, dashes and ellipses', () => {
    expect(html('"quoted" -- and so...')).toContain('“quoted” – and so…');
  });

  it('renders a definition list', () => {
    const out = html('Measure\n: The width of a column.');
    expect(out).toContain('<dt>Measure</dt>');
    expect(out).toContain('<dd>The width of a column.</dd>');
  });

  it('takes the allowed attributes from braces and no others', () => {
    const out = html('A paragraph {.note #first onclick=x}');
    expect(out).toContain('class="note"');
    expect(out).toContain('id="first"');
    expect(out).not.toContain('onclick');
  });

  it('draws a task list with boxes that cannot be ticked', () => {
    const out = html('- [x] done\n- [ ] to do');
    expect(out).toContain('contains-task-list');
    expect(out.match(/type="checkbox"/g)).toHaveLength(2);
    expect(out.match(/disabled/g)).toHaveLength(2);
  });

  it('renders footnotes', () => {
    const out = html('A claim.[^1]\n\n[^1]: Its source.');
    expect(out).toContain('footnote-ref');
    expect(out).toContain('class="footnotes"');
  });

  it('gives each heading its own slug and a ¶ link to it', () => {
    const out = html('## Next steps\n\n## Next steps');
    expect(out).toContain('<h2 id="next-steps">');
    expect(out).toContain('<h2 id="next-steps-1">');
    expect(out).toContain('<a class="heading-anchor" href="#next-steps"');
  });

  it('names the language of a fenced block and colours it', () => {
    const out = html('```ts\nconst a: number = 1;\n```');
    expect(out).toContain('<span class="code-lang">ts</span>');
    expect(out).toContain('class="language-ts"');
    expect(out).toContain('hljs-keyword');
  });

  it('leaves a placeholder for maths, and leaves prices alone', () => {
    const inline = renderMarkdown('Euler: $e^{i\\pi} + 1 = 0$, costing $5 and $10.');
    expect(inline.hasMath).toBe(true);
    expect(inline.html).toContain(`data-math-inline="${encodeURIComponent('e^{i\\pi} + 1 = 0')}"`);
    expect(inline.html).toContain('$5 and $10');
    const block = renderMarkdown('$$\nx = 1\n$$');
    expect(block.html).toContain(`data-math-block="${encodeURIComponent('x = 1')}"`);
  });

  it('leaves a placeholder for a mermaid diagram', () => {
    const out = renderMarkdown('```mermaid\nflowchart LR\n  A --> B\n```');
    expect(out.hasMermaid).toBe(true);
    expect(out.html).toContain('class="mermaid-block is-pending"');
    expect(unpacked(out.html.match(/data-mermaid="([^"]+)"/)?.[1])).toBe(
      'flowchart LR\n  A --> B\n',
    );
  });

  it('joins the lines of a paragraph, and keeps them for a typed line', () => {
    expect(html('one\ntwo')).not.toContain('<br');
    expect(html('one\ntwo', true)).toContain('<br');
  });

  it('renders harmless HTML and removes what could act or pass for the console', () => {
    const out = html(
      [
        '<kbd>Cmd</kbd> <b>bold</b>',
        '<img src=x onerror="alert(1)">',
        '<script>alert(1)</script>',
        '<p style="position:fixed;inset:0">over everything</p>',
        '<form action="https://example.test"><button>Allow</button></form>',
        '<a href="javascript:alert(1)">x</a>',
      ].join('\n\n'),
    );
    expect(out).toContain('<kbd>Cmd</kbd>');
    expect(out).toContain('<b>bold</b>');
    expect(out).not.toContain('onerror');
    expect(out).not.toContain('<script');
    expect(out).not.toContain('style=');
    expect(out).not.toContain('<form');
    expect(out).not.toContain('<button');
    expect(out).not.toContain('javascript:');
  });
});

describe('bare links', () => {
  it('leaves a file name alone, and still links a bare web address', () => {
    const { html } = renderMarkdown(
      'Wrote layout-note.md and run.sh; see github.com/a/b and https://x.io/y',
    );
    expect(html).not.toContain('layout-note.md"');
    expect(html).not.toContain('href="http://run.sh"');
    expect(html).toContain('href="http://github.com/a/b"');
    expect(html).toContain('href="https://x.io/y"');
  });
});

describe('file paths', () => {
  it('makes a path in text, or written as code, a link that carries the path', () => {
    const { html } = renderMarkdown(
      'Wrote /Users/toby/work/out/cloche.svg and `design/icon/index.html`, then ran `pnpm test`.',
    );
    expect(html).toContain('data-path="/Users/toby/work/out/cloche.svg"');
    expect(html).toContain('data-path="design/icon/index.html"');
    expect(html).not.toContain('data-path="pnpm test"');
  });
  it('leaves a web address a web link', () => {
    const { html } = renderMarkdown('See https://github.com/a/b/blob/main/docs/x.md for it.');
    expect(html).not.toContain('data-path');
  });
});
