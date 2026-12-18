import { describe, expect, it } from 'vitest';
import { headlineOf, howWords } from './headline.js';

const link = (name: string, kind: string, how = 'prompt') => ({ project_id: 1, name, kind, how });

describe("a thread card's headline", () => {
  it('is the initiative, before any area or repo', () => {
    expect(
      headlineOf([
        link('core', 'repo'),
        link('Emagineer platform', 'area'),
        link('Brickieverse', 'initiative'),
      ]),
    ).toBe('Brickieverse');
  });
  it('is the area when there is no initiative', () => {
    expect(headlineOf([link('core', 'repo'), link('Vulcan', 'area')])).toBe('Vulcan');
  });
  it('is nothing for a thread that only has repos', () => {
    expect(headlineOf([link('core', 'repo')])).toBeNull();
    expect(headlineOf([])).toBeNull();
  });
  it('prefers what the thread was linked to itself over what it inherited', () => {
    expect(
      headlineOf([link('Emagineer platform', 'area', 'parent'), link('Vulcan', 'area', 'area')]),
    ).toBe('Vulcan');
  });
  it('says how a link was made', () => {
    expect(howWords('operator')).toBe('you said so');
    expect(howWords('something new')).toBe('something new');
  });
});
