import { describe, expect, it } from 'vitest';
import { readRules } from './extractRules.js';

const file = `# Rules that bite

- **Writes go through repositories only, and every write takes an \`Actor\`.**
  Non-request writes stamp the System user.
- Cross-package imports use \`@app/*\`, never \`../..\`.
`;
const item = (quote: string) => ({
  title: 'Writes go through repositories',
  kind: 'rule',
  statement: 'Every write goes through a repository and takes an Actor.',
  quote,
});

describe('rules a model read out of a file', () => {
  it('are kept when their quote is in the file, whatever its emphasis marks and spacing', () => {
    const found = readRules(
      { items: [item('Writes go through repositories only, and every write takes an Actor.')] },
      file,
      'CLAUDE.md',
    );
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ kind: 'rule', source: 'CLAUDE.md' });
    expect(found[0]?.context).toContain('The file says');
  });
  it('are dropped when the quote is not in the file', () => {
    expect(
      readRules(
        { items: [item('Always deploy on Fridays and never write any tests at all.')] },
        file,
        'x',
      ),
    ).toEqual([]);
  });
  it('are dropped when the quote is too short to tie them to the file', () => {
    expect(readRules({ items: [item('never')] }, file, 'x')).toEqual([]);
  });
  it('are dropped when a field is missing or the kind is not one of ours', () => {
    const good = 'Cross-package imports use @app/*, never ../..';
    expect(readRules({ items: [{ ...item(good), kind: 'law' }] }, file, 'x')).toEqual([]);
    expect(readRules({ items: [{ ...item(good), statement: '' }] }, file, 'x')).toEqual([]);
    expect(readRules(null, file, 'x')).toEqual([]);
  });
});
