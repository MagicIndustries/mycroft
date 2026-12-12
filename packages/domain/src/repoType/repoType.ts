// What kind of repo a folder is, told from the files in it. The type picks the
// rules a session is given (instructions/) and the routine that makes a
// checkout runnable (docs/repo-setup.md). A folder can be more than one type:
// a Tauri app is also a Node package.

export const REPO_TYPES = [
  'hodor',
  'expo',
  'tauri',
  'rails',
  'ruby',
  'python',
  'unity',
  'node',
] as const;
export type RepoType = (typeof REPO_TYPES)[number];

/** How the detector looks at a folder: whether a path exists, and a file's text (null if absent). */
export type FolderProbe = { has(path: string): boolean; read(path: string): string | null };

function dependsOn(probe: FolderProbe, name: string): boolean {
  const text = probe.read('package.json');
  if (!text) return false;
  try {
    const pkg = JSON.parse(text) as Record<string, Record<string, string> | undefined>;
    return Boolean(pkg['dependencies']?.[name] ?? pkg['devDependencies']?.[name]);
  } catch {
    return false;
  }
}

/** The types of a folder, most specific first. Empty when nothing is recognised. */
export function detectRepoTypes(probe: FolderProbe): RepoType[] {
  const types: RepoType[] = [];
  if (probe.has('hodor.lock')) types.push('hodor');
  if (dependsOn(probe, 'expo')) types.push('expo');
  if (probe.has('src-tauri/tauri.conf.json') || probe.has('src-tauri/Cargo.toml'))
    types.push('tauri');
  if (probe.has('Gemfile')) {
    if (probe.has('config/application.rb')) types.push('rails');
    types.push('ruby');
  }
  if (probe.has('pyproject.toml')) types.push('python');
  if (probe.has('ProjectSettings/ProjectVersion.txt')) types.push('unity');
  if (probe.has('package.json')) types.push('node');
  return types;
}
