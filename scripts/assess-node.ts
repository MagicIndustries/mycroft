// Assess this machine as a Mycroft node: what it is, how busy it is, the
// limits it should start with, and what is missing. Plain code: it reads the
// machine and applies fixed rules (packages/domain/src/node/recommend.ts); no
// model is asked anything and nothing is written anywhere.
//
//   pnpm assess:node            the assessment, to read
//   pnpm assess:node --json     the same as JSON, for a set-up script to use
import { assessMachine, assessmentLines } from '../packages/domain/src/node/machine.js';

const assessment = await assessMachine();
if (process.argv.includes('--json')) console.log(JSON.stringify(assessment, null, 2));
else console.log(assessmentLines(assessment).join('\n'));
