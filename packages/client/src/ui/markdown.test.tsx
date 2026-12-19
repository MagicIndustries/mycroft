// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Markdown } from './Markdown.js';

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
    expect(container.querySelector('h2')?.textContent).toBe('Plan');
    expect(container.querySelector('strong')?.textContent).toBe('Bold');
    expect(container.querySelectorAll('li')).toHaveLength(2);
    expect(container.querySelector('table td')?.textContent).toBe('1');
  });

  it('shows raw HTML in the text as text, never as markup', () => {
    const { container } = render(
      <Markdown mode="markdown" text={'<img src=x onerror="alert(1)"> and <b>bold</b>'} />,
    );
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('b')).toBeNull();
    expect(container.textContent).toContain('<b>bold</b>');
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
