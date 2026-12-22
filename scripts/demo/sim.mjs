// Plays one demo session: makes the same calls to Mycroft that a Claude Code
// session on the Mycroft bus makes (its hooks and its bus tools), following
// the session's script in scenario.mjs. Started by fake-claude.mjs. Where a
// play has got to is kept per session title, so a session Mycroft restarts to
// hand it a message carries on from there.
import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { scriptFor, SCRIPTS } from './scenario.mjs';

const home = process.env.DEMO_HOME;
const id = process.env.SIM_ID;
const title = process.env.SIM_TITLE;
const cwd = process.env.SIM_CWD;
const model = process.env.SIM_MODEL;
const source = process.env.SIM_SOURCE;
const prompt = readFileSync(process.env.SIM_PROMPT_FILE, 'utf8');
// Slower or faster than the script's own pauses: DEMO_SPEED=2 is twice as fast.
const speed = Number(process.env.DEMO_SPEED || '1');
const env = Object.fromEntries(
  readFileSync(join(home, 'node.env'), 'utf8')
    .split('\n')
    .map((l) => /^([A-Z_]+)=(.*)$/.exec(l.trim()))
    .filter(Boolean)
    .map((m) => [m[1], m[2].replace(/^["']|["']$/g, '')]),
);
const BASE = env.MYCROFT_URL;
const headers = { 'content-type': 'application/json', 'x-mycroft-token': env.MYCROFT_TOKEN };
const agentFile = join(home, 'sim', 'agents', `${id}.json`);
const playsDir = join(home, 'sim', 'plays');
mkdirSync(playsDir, { recursive: true });
const playFile = join(playsDir, `${title.replace(/[^A-Za-z0-9._-]/g, '_')}.json`);
const logFile = join(home, 'sim', 'sim.log');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms / speed));
const log = (line) => {
  try {
    writeFileSync(logFile, `${new Date().toISOString()} ${title} ${line}\n`, { flag: 'a' });
  } catch {}
};

async function post(path, body) {
  try {
    const r = await fetch(`${BASE}${path}`, { method: 'POST', headers, body: JSON.stringify(body) });
    const text = await r.text();
    if (!r.ok) log(`${path} -> ${r.status} ${text.slice(0, 200)}`);
    return text ? JSON.parse(text) : {};
  } catch (e) {
    log(`${path} failed: ${e.message}`);
    return {};
  }
}
const hook = (event, body = {}) =>
  post(`/bridge/hooks/${event}`, { session_id: id, session_title: title, cwd, model, ...body });

function setStatus(status, state) {
  try {
    const a = JSON.parse(readFileSync(agentFile, 'utf8'));
    writeFileSync(agentFile, JSON.stringify({ ...a, status, ...(state ? { state } : { state: undefined }) }));
  } catch {}
}

const play = existsSync(playFile)
  ? JSON.parse(readFileSync(playFile, 'utf8'))
  : { script: pick(), next: 0, followUps: 0 };
/** Its script: by the session's name first (the thread's title), else by the ask at the end of its prompt. */
function pick() {
  const name = title.replace(/^t\d+-/, '').replace(/-/g, ' ');
  const byName = SCRIPTS.find((s) => s.match.test(name));
  return (byName ?? scriptFor(prompt.slice(-600))).name;
}
const save = () => writeFileSync(playFile, JSON.stringify(play));
const script = SCRIPTS.find((s) => s.name === play.script) ?? scriptFor('');
let toolN = 0;

/** Run steps from where the play is; returns the turn's closing words. */
async function run(steps, from = 0) {
  let said = null;
  for (let i = from; i < steps.length; i++) {
    const step = steps[i];
    if (steps === script.steps) {
      play.next = i + 1;
      save();
    }
    await sleep(900);
    if (step.wait) await sleep(step.wait);
    else if (step.tool)
      await hook('PreToolUse', { tool_name: step.tool, tool_input: step.input, tool_use_id: `toolu_${id.slice(0, 8)}_${toolN++}` });
    else if (step.progress) await post('/bridge/notes', { from: id, text: step.progress });
    else if (step.report) await post('/bridge/reports', { kind: 'result', from: id, text: step.report });
    else if (step.split)
      await post('/bridge/threads/split', {
        from: id,
        title: step.split.title,
        reason: 'This is separate work in another repo; it can go ahead on its own.',
        relation: step.split.blocking ? 'blocking' : 'aside',
        ask: step.split.ask,
        purpose: step.split.purpose,
      });
    else if (step.ask) {
      const options = step.ask.options.map((o) => ({ label: o.label, detail: o.description }));
      const recommended = step.ask.options.findIndex((o) => o.label === step.ask.recommended) + 1;
      await post('/bridge/questions', {
        from: id,
        question: step.ask.question,
        options,
        ...(recommended > 0 ? { recommended } : {}),
        ...(step.ask.blocking ? { blocking: true } : {}),
      });
      // A question it cannot go on without ends the turn; the answer starts the next.
      if (step.ask.blocking) return 'I have asked you how to go on, and will carry on when you answer.';
    } else if (step.permission) {
      setStatus('waiting', 'blocked');
      const answer = await hook('PermissionRequest', {
        tool_name: step.permission.tool,
        tool_input: step.permission.input,
        permission_suggestions: [],
      });
      setStatus('busy');
      const allowed = answer?.hookSpecificOutput?.decision?.behavior === 'allow';
      if (allowed) await hook('PreToolUse', { tool_name: step.permission.tool, tool_input: step.permission.input, tool_use_id: `toolu_${id.slice(0, 8)}_${toolN++}` });
      else {
        play.next = steps.length;
        save();
        return 'You said no to the upload, so I have stopped there. The rendered faces are on disk.';
      }
    } else if (step.say) said = step.say;
  }
  return said;
}

/** One turn: the prompt is taken, the work is done, the turn ends; mail may start another. */
async function turn(text) {
  setStatus('busy');
  const taken = await hook('UserPromptSubmit', { prompt: text });
  const mail = taken?.hookSpecificOutput?.additionalContext;
  let said;
  if (play.next < script.steps.length) said = await run(script.steps, play.next);
  else {
    const follow = script.followUp ?? [];
    if (follow.length > 0 && play.followUps < 1) {
      play.followUps += 1;
      save();
      said = await run(follow);
    } else {
      await sleep(1500);
      const gist = `${text}\n${mail ?? ''}`
        .replace(/<\/?mycroft-message[^>]*>/g, '')
        .split('\n')
        .map((l) => l.trim())
        .find((l) => l.length > 12 && !/^This (session|arrived)/.test(l));
      said = gist ? `Taken on board: ${gist.slice(0, 160)}` : 'Done.';
    }
  }
  const ended = await hook('Stop', { last_assistant_message: said ?? 'Done.', stop_hook_active: false });
  if (ended?.decision === 'block') return turn(ended.reason ?? '');
}

async function main() {
  log(`start (${source}) script=${play.script} next=${play.next}`);
  await post('/bridge/hello', { sessionId: id });
  await hook('SessionStart', { source });
  await turn(prompt);
  setStatus('idle', 'done');
  // Sits finished, as a background session does, until it is stopped.
  setInterval(() => {}, 60_000);
}

async function end() {
  await hook('SessionEnd', { reason: 'other' });
  try {
    unlinkSync(agentFile);
  } catch {}
  process.exit(0);
}
process.on('SIGTERM', () => void end());
process.on('SIGINT', () => void end());
main().catch((e) => {
  log(`crashed: ${e.stack}`);
  void end();
});
