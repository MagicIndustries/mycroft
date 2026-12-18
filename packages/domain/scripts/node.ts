// This machine as a node of Mycroft: its record, its tools, its checkouts, and
// putting a project's repos on it.
//   pnpm exec tsx --env-file-if-exists=.env packages/domain/scripts/node.ts <command>
//
//   register [repos-root]  make this machine's record; say where new clones go
//   survey                 look for every tool and record what was found
//   adopt                  take up the project folders already on this machine
//   declare                record, for each repo with none, the needs its files state
//   plan <project>         what putting the project here takes; changes nothing
//   deploy <project>       clone the project's repos that are not here
//   setup <folder>         what the repos in a folder need on this machine
import { createSystemActor } from '@hodor/core';
import { authService } from '../src/auth/auth.service.js';
import { nodeService, type RepoPlan } from '../src/node/node.service.js';

const [command, arg] = process.argv.slice(2);
const actor = createSystemActor((await authService.seedSystem()).user_id);

const show = (plans: RepoPlan[] | null) => {
  if (!plans) return console.log(`Mycroft knows no project called "${arg}".`);
  if (plans.length === 0)
    return console.log(`"${arg}" has no repos recorded. Run adopt on a machine that has it.`);
  for (const plan of plans)
    console.log(
      plan.folder
        ? `${plan.repo}: here, at ${plan.folder}\n${plan.report}\n`
        : plan.clone
          ? `${plan.repo}: not here. Would clone ${plan.clone.from} to ${plan.clone.to}\n`
          : `${plan.repo}: not here, and cannot be put here: ${plan.blocked}\n`,
    );
};

if (command === 'register') {
  const machine = arg ? await nodeService.setReposRoot(arg, actor) : await nodeService.here(actor);
  console.log(
    `machine ${machine.id}: ${machine.name} (${machine.hostname}, ${machine.platform}), repos root ${machine.reposRoot ?? 'not set'}`,
  );
} else if (command === 'survey') {
  const machine = await nodeService.survey(actor);
  for (const [tool, found] of Object.entries(machine.tools ?? {}))
    console.log(
      `${tool.padEnd(24)}${found === null ? 'not found' : found === true ? 'present' : found}`,
    );
} else if (command === 'adopt') {
  const did = await nodeService.adopt(actor);
  console.log(did.length ? did.join('\n') : 'nothing to take up');
} else if (command === 'declare') {
  const did = await nodeService.declareFromFiles(actor);
  console.log(did.length ? did.join('\n') : 'every repo here already has declared needs');
} else if (command === 'plan' && arg) show(await nodeService.plan(arg, actor));
else if (command === 'deploy' && arg) show(await nodeService.deploy(arg, actor));
else if (command === 'setup' && arg) console.log(await nodeService.setupFor(arg));
else {
  console.error(
    'usage: node.ts register [repos-root] | survey | adopt | declare | plan <project> | deploy <project> | setup <folder>',
  );
  process.exit(2);
}
process.exit(0);
