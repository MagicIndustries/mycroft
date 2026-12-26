import { describe, expect, it } from 'vitest';
import { linksFor, usableTerms, names } from './match.js';

const repos = [
  { id: 1, name: 'emagineer-core', aliases: 'core, the hub, backend', project_id: 10 },
  { id: 2, name: 'emagineerRN', aliases: 'rn, the app, mobile', project_id: 11 },
  { id: 3, name: 'embricks', aliases: 'bricks library', project_id: 12 },
];
const projects = [
  { id: 10, name: 'emagineer-core', kind: 'repo' as const, aliases: null },
  { id: 11, name: 'emagineerRN', kind: 'repo' as const, aliases: null },
  { id: 12, name: 'embricks', kind: 'repo' as const, aliases: null },
  { id: 20, name: 'Emagineer platform', kind: 'area' as const, aliases: 'platform' },
  { id: 21, name: 'Vulcan', kind: 'area' as const, aliases: null },
  { id: 30, name: 'Brickieverse', kind: 'initiative' as const, aliases: 'brick room' },
];
const members = [
  { project_id: 20, repo_id: 1 },
  { project_id: 20, repo_id: 2 },
  { project_id: 21, repo_id: 1 },
  { project_id: 21, repo_id: 3 },
  { project_id: 30, repo_id: 1 },
  { project_id: 30, repo_id: 2 },
];
const find = (text: string) => linksFor(text, repos, projects, members);

describe('names', () => {
  it('matches a word as a word, whatever its case', () => {
    expect(names('fix it in Core please', 'core')).toBe(true);
    expect(names('the hardcore mode', 'core')).toBe(false);
    expect(names('see emagineer-core/packages', 'core')).toBe(false);
    expect(names('show it in the  app', 'the app')).toBe(true);
  });
});

describe('linksFor', () => {
  it('files a thread about one repo under that repo, and under no area when several hold it', () => {
    const found = find('add a ticket in embricks for the mirrored part');
    expect(found.repos).toEqual([3]);
    expect(found.links).toEqual([
      { project_id: 12, how: 'prompt' },
      { project_id: 21, how: 'area' },
    ]);
    expect(found.primary).toBe(21);
    const core = find('tidy the hub nav');
    expect(core.links).toEqual([{ project_id: 10, how: 'prompt' }]);
    expect(core.primary).toBe(10);
  });

  it('files work across core and the app under the one area that holds both', () => {
    const found = find('add the referral code to the backend and show it in the app');
    expect(found.repos).toEqual([1, 2]);
    expect(found.links).toContainEqual({ project_id: 20, how: 'area' });
    expect(found.primary).toBe(20);
  });

  it('puts a named initiative first, and never guesses one from its repos', () => {
    const found = find('Brickieverse: add the next room to the app and store its settings in core');
    expect(found.links).toContainEqual({ project_id: 30, how: 'prompt' });
    expect(found.primary).toBe(30);
    expect(find('change core and the app').links.map((l) => l.project_id)).not.toContain(30);
  });

  it('does not file work under initiatives it only mentions', () => {
    const more = [
      ...projects,
      { id: 31, name: 'The Path', kind: 'initiative' as const, aliases: null },
    ];
    // From the operator's RN notes, 2026-12-26.
    const notes =
      'work on these items from my notes on the rn app: update the profile screen. Brickieverse card - clicking on it enters the brickieverse. The Path Card shows path stats';
    const found = linksFor(notes, repos, more, members);
    // The app, and the area that holds it; neither initiative.
    expect(found.links.map((l) => l.project_id)).toEqual([11, 20]);
    expect(found.primary).toBe(20);
    // Named alone, with no repo, it is what the work is about.
    expect(linksFor('rethink the path rewards', repos, more, members).primary).toBe(31);
    expect(linksFor('on the Path: stage unlocks in the app', repos, more, members).primary).toBe(
      31,
    );
  });

  it('finds nothing in text that names nothing', () => {
    expect(find('what should I have for lunch')).toEqual({ repos: [], links: [], primary: null });
  });
});

describe('terms on record', () => {
  const repos = [{ id: 1, name: 'emagineer-core', aliases: null, project_id: 10 }];
  const projects = [
    { id: 10, name: 'emagineer-core', kind: 'repo' as const, aliases: null },
    { id: 20, name: 'Brickieverse', kind: 'initiative' as const, aliases: null },
  ];
  it('name a repo through its own project, and a wider project directly', () => {
    const terms = [
      { project_id: 10, term: 'the hub' },
      { project_id: 20, term: 'display room' },
    ];
    const found = linksFor('the display room: tidy it in the hub', repos, projects, [], terms);
    expect(found.repos).toEqual([1]);
    expect(found.links.map((l) => l.project_id).sort()).toEqual([10, 20]);
    // Named in passing beside a repo, an initiative is not what the work is about.
    expect(
      linksFor('tidy the hub and the display room', repos, projects, [], terms).links.map(
        (l) => l.project_id,
      ),
    ).toEqual([10]);
  });
  it('change nothing when there are none', () => {
    expect(linksFor('tidy the hub', repos, projects, []).links).toEqual([]);
  });
});

describe('terms Mycroft may propose', () => {
  const typed = 'the brick room needs a new shelf layout, and the shelf editor is slow';
  it('must be words the operator typed', () => {
    expect(usableTerms(['brick room', 'display case'], typed, [], [])).toEqual(['brick room']);
  });
  it('must not already name something', () => {
    expect(usableTerms(['brick room', 'shelf editor'], typed, ['Brick Room'], [])).toEqual([
      'shelf editor',
    ]);
  });
  it('must not be something typed in a thread filed elsewhere', () => {
    expect(
      usableTerms(['shelf editor', 'brick room'], typed, [], ['rebuild the shelf editor tests']),
    ).toEqual(['brick room']);
  });
  it('drops very short ones and repeats', () => {
    expect(usableTerms(['is', 'brick room', 'Brick  Room'], typed, [], [])).toEqual(['brick room']);
  });
});
