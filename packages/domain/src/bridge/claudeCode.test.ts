import { describe, expect, it } from 'vitest';
import { extraPluginArgs } from './claudeCode.js';

describe('extraPluginArgs', () => {
  it('gives nothing when unset or empty', () => {
    expect(extraPluginArgs(undefined)).toEqual([]);
    expect(extraPluginArgs('')).toEqual([]);
  });
  it('gives one --plugin-dir per folder, skipping blanks', () => {
    expect(extraPluginArgs('/a/skills: /b/more ::')).toEqual([
      '--plugin-dir',
      '/a/skills',
      '--plugin-dir',
      '/b/more',
    ]);
  });
});
