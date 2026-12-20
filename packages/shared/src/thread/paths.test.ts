import { describe, expect, it } from 'vitest';
import { fileKind, imageType, isPath, pathsIn, splitPaths } from './paths.js';

describe('paths in text', () => {
  it('finds an absolute path and one from the home folder', () => {
    expect(
      pathsIn(
        'See /Users/toby/.mycroft/workspaces/t172/mycroft/design/icon/index.html and ~/Desktop/a.png.',
      ),
    ).toEqual([
      '/Users/toby/.mycroft/workspaces/t172/mycroft/design/icon/index.html',
      '~/Desktop/a.png',
    ]);
  });
  it('finds a relative path only when it has a folder and a known kind of file', () => {
    expect(pathsIn('Wrote design/icon/opus/cloche.svg, and/or cloche.svg, then src/app.')).toEqual([
      'design/icon/opus/cloche.svg',
    ]);
  });
  it('leaves web addresses and the sentence’s punctuation alone', () => {
    expect(pathsIn('At https://github.com/a/b/blob/main/x/y.md it says so.')).toEqual([]);
    expect(pathsIn('It is in /tmp/out/report.md.')).toEqual(['/tmp/out/report.md']);
  });
  it('cuts text into paths and what lies between', () => {
    expect(splitPaths('a /tmp/x/y.png b')).toEqual([
      { text: 'a ' },
      { text: '/tmp/x/y.png', path: '/tmp/x/y.png' },
      { text: ' b' },
    ]);
  });
  it('says whether a whole piece of text is a path', () => {
    expect(isPath('/Users/toby/dev/projects/emailAgent/apps/mailhat')).toBe(true);
    expect(isPath('design/icon/index.html')).toBe(true);
    expect(isPath('pnpm test')).toBe(false);
  });
});

describe('kinds of file', () => {
  it('knows pictures, pages, documents and video by name', () => {
    expect(fileKind('a/b.svg')).toBe('image');
    expect(fileKind('index.html')).toBe('page');
    expect(fileKind('RECOMMENDATION.md')).toBe('document');
    expect(fileKind('clip.mp4')).toBe('video');
    expect(fileKind('build.py')).toBe('other');
  });
  it('gives a picture its type', () => {
    expect(imageType('x.svg')).toBe('image/svg+xml');
    expect(imageType('x.jpg')).toBe('image/jpeg');
    expect(imageType('x.md')).toBeNull();
  });
});
