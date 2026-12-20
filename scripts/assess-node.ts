// Assess this machine as a Mycroft node: what it is, how busy it is, the
// limits it should start with, and what is missing. Plain code: it reads the
// machine and applies fixed rules (packages/domain/src/node/recommend.ts); no
// model is asked anything and nothing is written anywhere.
//
//   pnpm assess:node               the assessment, to read
//   pnpm assess:node --dedicated   for a machine nobody works on: it is recommended
//                                  no load ceiling, so it can be used fully
//   pnpm assess:node --json        the same as JSON, for a set-up script to use
//
// Without --dedicated the machine is taken to be shared with a person's own
// work, which is the careful reading.
import { assessMachine, assessmentLines } from '../packages/domain/src/node/machine.js';

const assessment = await assessMachine(process.argv.includes('--dedicated') ? 'dedicated' : 'shared');
if (process.argv.includes('--json')) console.log(JSON.stringify(assessment, null, 2));
else console.log(assessmentLines(assessment).join('\n'));
