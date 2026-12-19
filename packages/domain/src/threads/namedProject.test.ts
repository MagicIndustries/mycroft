import { describe, expect, it } from 'vitest';
import { namedProject } from './namedProject.js';

const projects = [
  { id: 1, name: 'Mycroft', aliases: 'the platform, my croft' },
  { id: 2, name: 'emagineer-core', aliases: null },
];
const prompt =
  'Research butler voices. Call this project "Butler Voice", related to the mycroft project';

describe('namedProject', () => {
  it('makes the project the prompt names, as part of the one it was said to belong with', () => {
    expect(
      namedProject({ newProject: 'Butler Voice', partOf: 'Mycroft' }, prompt, projects),
    ).toEqual({ make: 'Butler Voice', partOf: 1 });
  });

  it('takes the quotes off a name and ignores how it was spaced or cased', () => {
    expect(namedProject({ newProject: '"butler  voice"', partOf: null }, prompt, projects)).toEqual(
      {
        make: 'butler voice',
        partOf: null,
      },
    );
  });

  it('makes nothing when the name is not in the prompt', () => {
    expect(
      namedProject({ newProject: 'Voice Assistant', partOf: 'Mycroft' }, prompt, projects),
    ).toBe(null);
  });

  it('makes nothing when no name was read', () => {
    expect(namedProject({ newProject: null, partOf: 'Mycroft' }, prompt, projects)).toBe(null);
    expect(namedProject({ newProject: ' ', partOf: null }, prompt, projects)).toBe(null);
  });

  it('uses the existing project when the name is one it already goes by', () => {
    const text = 'call this project "the platform" please';
    expect(namedProject({ newProject: 'The Platform', partOf: null }, text, projects)).toEqual({
      existing: 1,
    });
  });

  it('makes it on its own when the project it belongs with is not one on record', () => {
    expect(
      namedProject({ newProject: 'Butler Voice', partOf: 'Jeeves' }, prompt, projects),
    ).toEqual({
      make: 'Butler Voice',
      partOf: null,
    });
  });
});
