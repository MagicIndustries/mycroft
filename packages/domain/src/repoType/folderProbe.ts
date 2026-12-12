import fs from 'node:fs';
import path from 'node:path';
import type { FolderProbe } from './repoType.js';

/** Look at a folder on this machine. A folder that cannot be read simply has nothing in it. */
export function probeFolder(folder: string): FolderProbe {
  return {
    has: (file) => fs.existsSync(path.join(folder, file)),
    read(file) {
      try {
        return fs.readFileSync(path.join(folder, file), 'utf8');
      } catch {
        return null;
      }
    },
  };
}
