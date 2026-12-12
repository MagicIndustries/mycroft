import { describe, expect, it } from 'vitest';
import { detectRepoTypes, type FolderProbe } from './repoType.js';

const folder = (files: Record<string, string>): FolderProbe => ({
  has: (path) => path in files,
  read: (path) => files[path] ?? null,
});

describe('detectRepoTypes', () => {
  it('recognises nothing in an empty folder', () => {
    expect(detectRepoTypes(folder({}))).toEqual([]);
  });
  it('calls a folder with hodor.lock a Hodor app, and a Node package', () => {
    expect(detectRepoTypes(folder({ 'hodor.lock': '', 'package.json': '{}' }))).toEqual([
      'hodor',
      'node',
    ]);
  });
  it('tells Expo from its dependency, not from the file name', () => {
    const pkg = JSON.stringify({ dependencies: { expo: '~54.0.0' } });
    expect(detectRepoTypes(folder({ 'package.json': pkg }))).toEqual(['expo', 'node']);
    expect(detectRepoTypes(folder({ 'package.json': '{}', 'app.json': '{}' }))).toEqual(['node']);
  });
  it('recognises Tauri, Rails, plain Ruby, Python and Unity', () => {
    expect(
      detectRepoTypes(folder({ 'src-tauri/tauri.conf.json': '', 'package.json': '{}' })),
    ).toEqual(['tauri', 'node']);
    expect(detectRepoTypes(folder({ Gemfile: '', 'config/application.rb': '' }))).toEqual([
      'rails',
      'ruby',
    ]);
    expect(detectRepoTypes(folder({ Gemfile: '' }))).toEqual(['ruby']);
    expect(detectRepoTypes(folder({ 'pyproject.toml': '' }))).toEqual(['python']);
    expect(detectRepoTypes(folder({ 'ProjectSettings/ProjectVersion.txt': '' }))).toEqual([
      'unity',
    ]);
  });
  it('survives a package.json that is not JSON', () => {
    expect(detectRepoTypes(folder({ 'package.json': 'not json' }))).toEqual(['node']);
  });
});
