// What each project folder needs to be runnable, and what this machine lacks.
//   pnpm exec tsx --env-file-if-exists=.env packages/domain/scripts/repo-setup.ts [folder ...]
// With no folders it reports on every folder of every project.
import { projectFolderService } from '../src/projectFolder/projectFolder.service.js';
import { reportText, setupReport } from '../src/repoType/setupReport.js';

const asked = process.argv.slice(2);
const folders = asked.length
  ? asked
  : [...new Set((await projectFolderService.findAll()).map((folder) => folder.path))].sort();
for (const folder of folders) console.log(`${reportText(await setupReport(folder), folder)}\n`);
process.exit(0);
