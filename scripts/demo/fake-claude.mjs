#!/usr/bin/env node
// `claude` for the demo instance only (instance.sh puts it first on that
// server's PATH). It answers the calls Mycroft makes of the Claude Code CLI:
//
//   -p / --print ...          Mycroft's own model calls: passed to the real CLI
//   --bg <prompt> --name T    a session: played by sim.mjs from scenario.mjs
//   --resume <id> --bg ...    the same, carrying on from where its play left off
//   agents --json             the sessions it is playing, as Claude Code lists them
//   stop <id8>                stops one
//   auth status               a made-up login
//
// It never starts a real session, so no repo, file or account is touched.
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const home = process.env.DEMO_HOME;
const agentsDir = join(home, 'sim', 'agents');
mkdirSync(agentsDir, { recursive: true });
const args = process.argv.slice(2);
const flag = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};

function listAgents() {
  const out = [];
  for (const f of readdirSync(agentsDir)) {
    try {
      const a = JSON.parse(readFileSync(join(agentsDir, f), 'utf8'));
      // A player that died without tidying up is not listed.
      if (a.pid) {
        try {
          process.kill(a.pid, 0);
        } catch {
          unlinkSync(join(agentsDir, f));
          continue;
        }
      }
      out.push(a);
    } catch {}
  }
  return out;
}

if (args[0] === '-p' || args.includes('--print')) {
  const real = spawn(process.env.DEMO_REAL_CLAUDE || 'claude', args, { stdio: 'inherit' });
  real.on('exit', (code) => process.exit(code ?? 1));
} else if (args[0] === '--version') {
  console.log('2.1.999 (demo)');
} else if (args[0] === 'auth') {
  console.log(
    JSON.stringify({ loggedIn: true, email: 'demo@mycroft.test', orgName: 'Demo', planTier: 'max_5x' }),
  );
} else if (args[0] === 'agents') {
  console.log(JSON.stringify(listAgents()));
} else if (args[0] === 'stop') {
  const prefix = args[1] ?? '';
  const agent = listAgents().find((a) => a.sessionId.startsWith(prefix));
  if (!agent) {
    console.error(`No session matching ${prefix}`);
    process.exit(1);
  }
  try {
    process.kill(agent.pid, 'SIGTERM');
  } catch {}
  // Wait for the player to say it has ended.
  const file = join(agentsDir, `${agent.sessionId}.json`);
  for (let i = 0; i < 50 && existsSync(file); i++) await new Promise((r) => setTimeout(r, 100));
  if (existsSync(file)) unlinkSync(file);
  console.log(`Stopped ${prefix}`);
} else if (args.includes('--bg')) {
  const prompt = flag('--bg') ?? '';
  const title = flag('--name') ?? 'session';
  const resumed = flag('--resume');
  const sessionId = randomUUID();
  const promptFile = join(home, 'sim', `${sessionId}.prompt`);
  writeFileSync(promptFile, prompt);
  const child = spawn(process.execPath, [join(here, 'sim.mjs')], {
    detached: true,
    stdio: ['ignore', 'ignore', 'ignore'],
    env: {
      ...process.env,
      SIM_ID: sessionId,
      SIM_TITLE: title,
      SIM_CWD: process.cwd(),
      SIM_PROMPT_FILE: promptFile,
      SIM_SOURCE: resumed ? 'resume' : 'startup',
      SIM_MODEL: flag('--model') ?? 'claude-sonnet-5-5',
    },
  });
  writeFileSync(
    join(agentsDir, `${sessionId}.json`),
    JSON.stringify({ sessionId, name: title, kind: 'background', pid: child.pid, status: 'busy', cwd: process.cwd() }),
  );
  child.unref();
  console.log(`Started ${title} (${sessionId.slice(0, 8)}) in the background`);
} else {
  console.error(`fake claude: not handled: ${args.join(' ')}`);
  process.exit(2);
}
