#!/usr/bin/env node
// A run-through of threads, splits, sub-agents and Mycroft's own threads,
// driven through the control API so it can be watched live in the console.
//
//   node scripts/thread-run.mjs <token-file> [base-url] [--pace <seconds>]
//
// --pace holds for that many seconds before each step, and before a proposal
// is taken, so each new thing has time to be seen before the next one starts.
// Without it the steps follow one another as fast as the sessions allow.
//
// It starts real sessions. It waits by asking the server what has happened,
// never by sleeping for a fixed time, so it takes as long as the sessions do
// and no longer. It prints each step with the time since the run began.
import fs from 'node:fs';

const args = process.argv.slice(2);
const paceAt = args.indexOf('--pace');
const pace = paceAt === -1 ? 0 : Number(args[paceAt + 1]);
if (paceAt !== -1) args.splice(paceAt, 2);
if (!Number.isFinite(pace) || pace < 0) {
  console.error('--pace needs a number of seconds');
  process.exit(2);
}
const [tokenFile, base = 'http://localhost:4577/control'] = args;
if (!tokenFile) {
  console.error('usage: node scripts/thread-run.mjs <token-file> [base-url] [--pace <seconds>]');
  process.exit(2);
}
const token = fs.readFileSync(tokenFile, 'utf8').trim();
const began = Date.now();
const clock = () => `${String(Math.round((Date.now() - began) / 1000)).padStart(4)}s`;
const log = (text) => console.log(`${clock()}  ${text}`);
/** Hold before the next step, when a pace was asked for. */
const beat = () => (pace > 0 ? new Promise((r) => setTimeout(r, pace * 1000)) : Promise.resolve());

async function call(method, path, body) {
  const res = await fetch(base + path, {
    method,
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${await res.text()}`);
  return res.json();
}
const threads = async () => (await call('GET', '/console/threads')).threads;
const thread = async (id) => (await threads()).find((t) => t.id === id);
const say = (text, thread_id = null, model) =>
  call('POST', '/console/say', { text, thread_id, ...(model ? { model } : {}) });

// PLACEHOLDERS, not measured: how often the server is asked, and how long one
// wait may last before the run gives up on it and says so.
const ASK_EVERY_MS = 1500;
const GIVE_UP_MS = 8 * 60 * 1000;

/** Ask until `ready` answers something truthy; null when it never does. */
async function until(what, ready) {
  const from = Date.now();
  for (;;) {
    const got = await ready();
    if (got) return got;
    if (Date.now() - from > GIVE_UP_MS) {
      log(`GAVE UP waiting for ${what}`);
      return null;
    }
    await new Promise((r) => setTimeout(r, ASK_EVERY_MS));
  }
}
/** A thread whose session has started and is no longer working. */
const settled = (id) =>
  until(`thread ${id} to finish its turn`, async () => {
    const t = await thread(id);
    return t && t.workers.length > 0 && !['running', 'unstarted'].includes(t.state) ? t : null;
  });
const describe = (t) =>
  `"${t.title}" [${t.state}] ${t.workers.map((w) => [w.model, w.effort, w.node].filter(Boolean).join('/')).join(', ')}`;

const failures = [];
const expect = (ok, what) => {
  log(`${ok ? 'ok  ' : 'FAIL'} ${what}`);
  if (!ok) failures.push(what);
};

// ---- 1. A larger task: sub-agents, an outside call, and splits it asks for itself
log('1. starting the main thread on sonnet');
// /new: a plain line with no thread in focus is said to Mycroft, which reads it first.
const started = await say(
  [
    '/new Plan a small toy lending library service. Keep every file short. Do these in order:',
    '1. With the Agent tool, start two sub-agents at the same time: one writes schema.md (three tables), the other writes api.md (five endpoints), both in your folder.',
    '2. Fetch https://example.com with WebFetch and write its page title into notes.md. This stands in for a call to an outside service.',
    '3. Seed data is separate work. Call propose_split for it as blocking work, with model "haiku", asking for a seed.sql that fits schema.md (give the full path of schema.md in the ask).',
    '4. Start one more sub-agent whose only job is to call the mycroft propose_split tool itself, as an aside, with model "haiku", asking for a one-paragraph README.md for the service.',
    'Then call report_result with what you did.',
  ].join('\n'),
  null,
  'sonnet',
);
const A = started.thread_id;
expect(started.did === 'started' && A, `main thread started (${A})`);

// Take whatever a session proposes, as it is proposed, for the whole run.
const taken = new Set();
let watching = true;
const watcher = (async () => {
  while (watching) {
    for (const t of await threads()) {
      if (t.nudge && t.nudge.source === 'session' && !taken.has(t.nudge.id)) {
        taken.add(t.nudge.id);
        await beat();
        const answer = await call('POST', '/console/nudges/take', { id: t.nudge.id });
        log(`   took a session's proposal: "${t.nudge.title}" (${t.nudge.relation}) -> ${answer.message}`);
      }
    }
    await new Promise((r) => setTimeout(r, ASK_EVERY_MS));
  }
})();

// ---- 2. While that runs: a draft that drifts, checked the way typing is
await until('the main thread to be named and running', async () => {
  const t = await thread(A);
  return t && t.workers.length > 0 ? t : null;
});
await beat();
log('2. sending a drifting draft to the split check (as the console does while you type)');
const checked = await call('POST', '/console/suggest', {
  thread_id: A,
  text: 'write a small benchmark script that times how fast sqlite can match ten thousand borrowers to overdue toys',
});
expect(checked.nudge?.kind === 'split', `the check suggested a split: ${checked.nudge?.title ?? 'nothing'}`);
let B = null;
if (checked.nudge) {
  await beat();
  const took = await call('POST', '/console/nudges/take', { id: checked.nudge.id });
  B = took.thread_id;
  expect(took.did === 'focus' && B !== A, `taking it made a new thread (${B})`);
  await call('POST', '/console/say', { thread_id: B, text: '/model haiku' });
  await say(
    'write bench.py: time how fast sqlite matches ten thousand borrowers to overdue toys, run it once, and report the timing with report_result',
    B,
  );
}

// ---- 3. A split by command, on a different model
await beat();
log('3. /split by command');
const split = await say(
  '/split use the Agent tool to start one sub-agent that lists the files in the parent thread folder, then call report_result with the list',
  A,
);
const C = split.thread_id;
expect(split.did === 'focus' && C !== A, `/split made a thread the main one waits on (${C})`);

// ---- 4. Wait for everything, then close what the main thread waits on
log('4. waiting for the sessions');
const a1 = await settled(A);
if (a1) log(`   main: ${describe(a1)}`);
const children = async () => (await threads()).filter((t) => t.parent_id === A);
await until('the two proposals to become threads', async () => ((await children()).length >= 4 ? true : null));
for (const child of await children()) {
  const done = await settled(child.id);
  if (done) log(`   child: ${describe(done)} (${done.relation}, model asked: ${done.model ?? 'parent default'})`);
}
watching = false;
await watcher;

await beat();
const refused = await say('/done', A);
expect(refused.did === 'error', `closing the main thread is refused while it waits: ${refused.message}`);
for (const child of (await children()).filter((t) => t.relation === 'blocking')) {
  await beat();
  const closed = await say('/done', child.id);
  expect(closed.did === 'changed', `closed "${child.title}"`);
}
const a2 = await until('the main thread to take the results', async () => {
  const t = await thread(A);
  return t && t.state !== 'running' ? t : null;
});
if (a2) log(`   main after results: ${describe(a2)}`);

// ---- 5. What the graph shows
const tree = await call('GET', '/console/tree');
const count = (kind, owner) =>
  tree.nodes.filter((n) => n.kind === kind && (!owner || n.owner === owner)).length;
log(
  `5. the graph: ${count('thread', 'operator')} of your threads, ${count('thread', 'mycroft')} of Mycroft's, ${count('session')} sessions, ${count('agent')} sub-agents, ${count('command')} recent commands, ${count('action')} things Mycroft did`,
);
const kids = await children();
expect(kids.length >= 4, `the main thread has ${kids.length} threads split out of it (wanted 4: draft, /split, and two proposals)`);
expect(kids.some((t) => t.splitBy === 'session' && t.model === 'haiku'), 'a session asked for a split on a different model (haiku)');
expect(count('agent') >= 3, `sub-agents were seen (${count('agent')})`);
expect(
  tree.nodes.some((n) => n.kind === 'command' && /WebFetch/.test(n.label)) ||
    (await call('GET', `/console/tree/commands?node=${tree.nodes.find((n) => n.kind === 'session' && n.label.startsWith(`t${A}-`))?.id}`)).items.some((c) => c.name === 'WebFetch'),
  'the outside call (WebFetch) shows as a command of the main session',
);
expect(count('action') > 0 && count('thread', 'mycroft') > 0, "Mycroft's own threads recorded what it did");
const models = new Set(tree.nodes.filter((n) => n.kind === 'session' && n.meta).map((n) => n.meta.split(' · ')[0]));
expect(models.size >= 2, `sessions ran on more than one model: ${[...models].join(', ')}`);

// ---- 6. A thread a session proposed finishes by itself; one the operator started never does
const proposed = kids.find((t) => t.splitBy === 'session' && t.relation === 'aside');
if (proposed) {
  log(`6. waiting for "${proposed.title}" to finish by itself`);
  const sessionOf = async () =>
    (await call('GET', '/console/tree')).nodes.find(
      (n) => n.kind === 'session' && n.label.startsWith(`t${proposed.id}-`),
    );
  const finished = await until('its session to sleep and the thread to close', async () => {
    const t = await thread(proposed.id);
    return (await sessionOf())?.state === 'asleep' && t?.state === 'done' ? t : null;
  });
  expect(Boolean(finished), 'its session was put to sleep and Mycroft closed the thread');
  const mine = (await threads()).filter((t) => [A, B].includes(t.id));
  expect(
    mine.length === 2 && mine.every((t) => t.state !== 'done'),
    'the threads the operator started are still open',
  );
  const sessions = (await call('GET', '/console/tree')).nodes.filter(
    (n) => n.kind === 'session' && [A, B].some((id) => n.label.startsWith(`t${id}-`)),
  );
  expect(
    sessions.every((n) => n.state !== 'asleep'),
    'no session of an open thread the operator started was put to sleep',
  );
  if (finished) {
    await beat();
    await say('/reopen', proposed.id);
    const sent = await say('add one more sentence to the file you wrote, then stop', proposed.id);
    expect(sent.did === 'sent', `reopened and sent to: ${sent.message}`);
    const woke = await until('its session to wake', async () => {
      const s = await sessionOf();
      return s && s.state !== 'asleep' && s.state !== 'ended' ? s : null;
    });
    expect(Boolean(woke), `its session woke to take the prompt (${woke?.state ?? 'never'})`);
  }
}

if (pace > 0) log(`paced: ${pace}s held before each step`);
log(failures.length === 0 ? 'ALL PASSED' : `${failures.length} FAILED:\n  - ${failures.join('\n  - ')}`);
process.exit(failures.length === 0 ? 0 : 1);
