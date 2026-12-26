import { describe, expect, it } from 'vitest';
import {
  candidatesFor,
  existsIn,
  inArea,
  phrasesOf,
  projectsForFiles,
  whatOf,
  wordsOf,
} from './areas.js';

describe('an area', () => {
  it('holds the file itself, what is under a folder, and what a glob matches', () => {
    expect(inArea('src/screens/path', 'src/screens/path/PathScreen.tsx')).toBe(true);
    expect(inArea('./src/screens/path/', 'src/screens/path')).toBe(true);
    expect(inArea('src/screens/path', 'src/screens/pathfinder/x.ts')).toBe(false);
    expect(inArea('src/**/brickieverse*', 'src/features/brickieverseRoom/a.ts')).toBe(true);
    expect(inArea('migrations/*_path_*.sql', 'migrations/0042_path_stages.sql')).toBe(true);
    expect(inArea('migrations/*_path_*.sql', 'migrations/0043_shop.sql')).toBe(false);
  });

  it('links a thread to the projects whose active areas its changed files fall in', () => {
    const areas = [
      { project_id: 44, repo_id: 17, path: 'src/screens/path', status: 'active' },
      { project_id: 32, repo_id: 17, path: 'src/brickieverse', status: 'proposed' },
      { project_id: 43, repo_id: 15, path: 'packages/domain/src/character', status: 'active' },
    ];
    expect(
      projectsForFiles(areas, [
        { repo_id: 17, files: ['src/screens/path/Stage.tsx', 'src/brickieverse/Room.tsx'] },
        { repo_id: 15, files: ['packages/domain/src/shop/shop.ts'] },
      ]),
    ).toEqual([44]);
    // The same path in another repo is not the area.
    expect(projectsForFiles(areas, [{ repo_id: 15, files: ['src/screens/path/a.tsx'] }])).toEqual(
      [],
    );
  });
});

describe('proposing areas', () => {
  it('reads names, files and folders as words', () => {
    expect(wordsOf('CharacterEditorScreen.tsx')).toEqual(['character', 'editor', 'screen']);
    expect(wordsOf('brickies')).toEqual(['brickie']);
    expect(phrasesOf(['The Path', 'path', 'Character Editor'])).toEqual([
      ['path'],
      ['character', 'editor'],
    ]);
  });

  it('finds the shallowest place whose name holds a phrase, and not words inside other words', () => {
    const files = [
      'src/screens/path/PathScreen.tsx',
      'src/screens/path/StageCard.tsx',
      'src/utils/filepath.ts',
      'src/components/PathProgress.tsx',
      'src/features/character-editor/Editor.tsx',
      'migrations/0042_path_stages.sql',
    ];
    expect(candidatesFor(files, ['The Path'])).toEqual([
      { path: 'src/screens/path', what: 'screen', files: 2 },
      { path: 'src/components/PathProgress.tsx', what: 'file', files: 1 },
      { path: 'migrations/0042_path_stages.sql', what: 'table', files: 1 },
    ]);
    expect(candidatesFor(files, ['Character Editor'])).toEqual([
      { path: 'src/features/character-editor', what: 'folder', files: 1 },
    ]);
  });

  it('says what a place is from where it sits', () => {
    expect(whatOf('packages/domain/src/path/path.table.ts', false)).toBe('table');
    expect(whatOf('packages/apis/control/src/routers/path.router.ts', false)).toBe('route');
    expect(whatOf('app/(tabs)/path', true)).toBe('folder');
  });

  it('keeps only paths the model gave that are really in the repo', () => {
    const files = ['src/screens/path/PathScreen.tsx'];
    expect(existsIn(files, 'src/screens/path')).toBe(true);
    expect(existsIn(files, 'src/screens/path/PathScreen.tsx')).toBe(true);
    expect(existsIn(files, 'src/screens/paths')).toBe(false);
  });
});
