#!/usr/bin/env node
// A workload shaped like three real days of work (14 to 16 December 2026 on
// styx), driven through the control API so the threads can be watched as they
// pile up. Six lines of work run at once, split to three and four levels, land
// on one shared branch, and are talked to while they work.
//
//   node scripts/workload-run.mjs <token-file> [base-url] [--pace <seconds>] [--lanes <n>]
//
// What it copies from the real days, and what stands in for it:
//   - six lines of work at once        -> six top-level threads (--lanes limits them)
//   - work that grew its own follow-ups -> /split and /aside, nested under the thread they came from
//   - a stack of pull requests          -> a chain of threads, each waiting on the next
//   - every branch adding a migration   -> every thread appends a line to journal.txt in one
//     to the same journal file             practice repo and lands it on main, so they collide
//   - "529 is merged", "pick it up"     -> the operator telling one thread what another landed
//   - a new request typed mid-task      -> a message sent to a thread while its session works
//
// It starts real sessions (all on haiku, with small tasks). It waits by asking
// the server what has happened, never by sleeping for a fixed time.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const args = process.argv.slice(2);
const option = (name, fallback) => {
  const at = args.indexOf(name);
  if (at === -1) return fallback;
  const value = Number(args[at + 1]);
  args.splice(at, 2);
  if (!Number.isFinite(value) || value < 0) {
    console.error(`${name} needs a number`);
    process.exit(2);
  }
  return value;
};
const pace = option('--pace', 0);
const laneLimit = option('--lanes', 6);
const [tokenFile, base = 'http://localhost:4577/control'] = args;
if (!tokenFile) {
  console.error('usage: node scripts/workload-run.mjs <token-file> [base-url] [--pace <seconds>] [--lanes <n>]');
  process.exit(2);
}
const token = fs.readFileSync(tokenFile, 'utf8').trim();
const began = Date.now();
const clock = () => `${String(Math.round((Date.now() - began) / 1000)).padStart(4)}s`;
const log = (text) => console.log(`${clock()}  ${text}`);
const beat = () => (pace > 0 ? new Promise((r) => setTimeout(r, pace * 1000)) : Promise.resolve());

async function call(method, route, body) {
  const res = await fetch(base + route, {
    method,
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  if (!res.ok) throw new Error(`${method} ${route}: ${res.status} ${await res.text()}`);
  return res.json();
}
const threads = async () => (await call('GET', '/console/threads')).threads;
const thread = async (id) => (await threads()).find((t) => t.id === id);
const say = (text, thread_id = null, model) =>
  call('POST', '/console/say', { text, thread_id, ...(model ? { model } : {}) });

// PLACEHOLDERS, not measured: how often the server is asked, and how long one
// wait may last before the run gives up on it and says so.
const ASK_EVERY_MS = 1500;
const GIVE_UP_MS = 10 * 60 * 1000;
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
const hasSession = (id) =>
  until(`thread ${id} to get a session`, async () => {
    const t = await thread(id);
    return t && t.workers.length > 0 ? t : null;
  });
const settled = (id) =>
  until(`thread ${id} to finish its turn`, async () => {
    const t = await thread(id);
    return t && t.workers.length > 0 && !['running', 'unstarted'].includes(t.state) ? t : null;
  });

const failures = [];
const expect = (ok, what) => {
  log(`${ok ? 'ok  ' : 'FAIL'} ${what}`);
  if (!ok) failures.push(what);
};

// ---- The practice repo every thread lands on
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'mycroft-workload-'));
const origin = path.join(home, 'origin.git');
const git = (cwd, ...a) =>
  execFileSync('git', ['-c', 'user.name=workload', '-c', 'user.email=workload@example.invalid', ...a], { cwd, stdio: 'pipe' }).toString();
git(home, 'init', '-q', '--bare', '-b', 'main', origin);
const seed = path.join(home, 'seed');
git(home, 'clone', '-q', origin, seed);
fs.writeFileSync(path.join(seed, 'journal.txt'), '0000_start\n');
fs.writeFileSync(path.join(seed, 'README.md'), 'Practice repo for the Mycroft workload run.\n');
git(seed, 'add', '.');
git(seed, 'commit', '-q', '-m', 'start');
git(seed, 'push', '-q', 'origin', 'HEAD:main');
log(`practice repo: ${origin}`);

/** The task every thread does: a small change that lands on the shared main. */
const land = (key, what) =>
  [
    `${what}`,
    `This is practice work in a practice repo. Keep it short and do exactly this:`,
    // Mycroft's standing rule is to get repos with bring_repo, which cannot
    // supply a throwaway repo; the six-lane run failed on a session that kept
    // to that rule (2026-12-20). So the exception is said outright.
    `1. If ./repo does not exist in your folder, run: git clone ${origin} repo (this practice repo is not one Mycroft's bring_repo can supply, so cloning it yourself is allowed here)`,
    `2. In ./repo make a branch named work/${key}, write the file ${key}.md with one sentence about the task above, and add ONE line "${key}" at the END of journal.txt. Commit both.`,
    `3. Land it: git fetch origin, merge origin/main into your branch, and if journal.txt conflicts keep every line from both sides. Then git push origin HEAD:main. If the push is refused because main moved, fetch, merge and push again.`,
    `4. Call the mycroft report_result tool with a summary saying that work/${key} landed on main, and whether you met a conflict or a refused push.`,
    `Do not start any other work and do not propose a split.`,
  ].join('\n');

// ---- The six lines of work, each with what split out of it on the real days.
// how: 'split' (the parent waits on it) or 'aside' (it does not).
const lanes = [
  {
    key: 'brick-room',
    ask: 'Brickieverse: get the Brick Room running in the hub and in the app.',
    kids: [
      { key: 'room-hub-screen', how: 'split', ask: 'Brickieverse: the hub screen for the Brick Room.' },
      {
        key: 'framework-rooms-as-data',
        how: 'split',
        ask: 'Framework change the room work needs: rooms and maps as data, not generated code.',
        kids: [
          { key: 'publish-bricks-library', how: 'split', ask: 'Tag and publish the bricks library so the framework change can be picked up.' },
        ],
      },
      { key: 'ci-typecheck-memory', how: 'aside', ask: 'CI: the typecheck step runs out of memory; fix it.' },
    ],
  },
  {
    key: 'brickie-tools',
    ask: 'Brickie tools: the Make screen, then portraits, then high-resolution renders.',
    kids: [
      { key: 'choose-features-fix', how: 'aside', ask: 'Make screen: the "Choose Features" option is wrong; fix it.' },
      {
        key: 'render-provider',
        how: 'split',
        ask: 'Rendering behind a provider, so renders do not only work on one machine.',
        kids: [
          {
            key: 'render-on-batch',
            how: 'split',
            ask: 'Renders drawn on cloud batch machines.',
            kids: [{ key: 'gpu-quota-docs', how: 'aside', ask: 'Docs: how to ask for the GPU quota, checked against the latest instructions.' }],
          },
        ],
      },
    ],
  },
  {
    key: 'web-demo',
    ask: 'Staff demo site: a web build of the app that staff can open in a browser.',
    kids: [
      { key: 'home-card-gap', how: 'aside', ask: 'Home screen: fix the gap under the advent card.' },
      {
        key: 'demo-server',
        how: 'split',
        ask: 'The server side of the demo site.',
        kids: [
          {
            key: 'demo-accounts',
            how: 'split',
            ask: 'Demo accounts that sign in by themselves.',
            kids: [{ key: 'demo-users-verified', how: 'split', ask: 'Mark demo, test and staff users as having verified emails.' }],
          },
        ],
      },
    ],
  },
  {
    key: 'referral-links',
    ask: 'Referral codes in deep links, in the app and on the server.',
    kids: [{ key: 'referral-qr-ticket', how: 'aside', ask: 'Ticket: scan a referrer QR code on the subscription screen.' }],
  },
  {
    // A stack of pull requests: each one based on the one before.
    key: 'moc-is-a-design',
    ask: 'Decision record: a MOC is a design with its own instructions.',
    kids: [
      {
        key: 'moc-origin',
        how: 'split',
        ask: 'Designs carry an origin: official, MOC or minifig.',
        kids: [
          {
            key: 'moc-basis',
            how: 'split',
            ask: 'A MOC records what it is based on.',
            kids: [{ key: 'moc-hub-screen', how: 'split', ask: 'The MOCs screen in the hub.' }],
          },
        ],
      },
    ],
  },
  { key: 'deploys', ask: 'Releases: note which changes are on main, ready to deploy to test and then production.' },
].slice(0, laneLimit);

// Take whatever a session proposes, for the whole run, as the console would show it.
const taken = new Set();
let watching = true;
const watcher = (async () => {
  while (watching) {
    for (const t of await threads()) {
      if (t.nudge && t.nudge.source === 'session' && !taken.has(t.nudge.id)) {
        taken.add(t.nudge.id);
        const answer = await call('POST', '/console/nudges/take', { id: t.nudge.id }).catch((e) => ({ message: String(e) }));
        log(`   took a session's proposal: "${t.nudge.title}" -> ${answer.message}`);
      }
    }
    await new Promise((r) => setTimeout(r, ASK_EVERY_MS));
  }
})();

// ---- 1. Start every line of work
const ids = new Map(); // key -> thread id
const depthOf = new Map();
const parentOf = new Map();
log(`1. starting ${lanes.length} lines of work`);
for (const lane of lanes) {
  await beat();
  // /new: a plain line with no thread in focus is said to Mycroft, which reads it first.
  const started = await say(`/new ${land(lane.key, lane.ask)}`, null, 'haiku');
  expect(started.did === 'started' && started.thread_id, `started ${lane.key} (${started.thread_id})`);
  ids.set(lane.key, started.thread_id);
  depthOf.set(lane.key, 0);
}

// ---- 2. Split out what each line gave rise to, level by level, lanes in step
log('2. splitting work out, level by level');
let level = lanes.flatMap((lane) => (lane.kids ?? []).map((kid) => ({ kid, parent: lane.key })));
while (level.length > 0) {
  const next = [];
  for (const { kid, parent } of level) {
    const parentId = ids.get(parent);
    if (!parentId || !(await hasSession(parentId))) {
      expect(false, `${kid.key} could not be split out: ${parent} never started`);
      continue;
    }
    await beat();
    const made = await say(`/${kid.how} ${land(kid.key, kid.ask)}`, parentId);
    expect(
      made.thread_id && made.thread_id !== parentId,
      `/${kid.how} ${kid.key} out of ${parent} (${made.thread_id ?? made.message})`,
    );
    if (!made.thread_id || made.thread_id === parentId) continue;
    ids.set(kid.key, made.thread_id);
    depthOf.set(kid.key, depthOf.get(parent) + 1);
    parentOf.set(kid.key, parent);
    for (const k of kid.kids ?? []) next.push({ kid: k, parent: kid.key });
  }
  level = next;
}

// ---- 3. The operator talks to threads while they work, as on the real days
log('3. messages typed while sessions work');
const typed = [
  ['web-demo', 'Before anything else: also write reset-password.md in ./repo saying the password reset was done, commit it and land it the same way.'],
  ['brick-room', 'The framework change has been published. Fetch origin in ./repo and say in one line what is on main now.'],
  ['deploys', 'Everything so far is merged. Fetch origin in ./repo and list the lines of journal.txt on main with report_result.'],
  ['referral-links', 'The team id is TEAM123. Add it as a second line of referral-links.md, commit and land it the same way.'],
].filter(([key]) => ids.has(key));
for (const [key, text] of typed) {
  await beat();
  const sent = await say(text, ids.get(key));
  const state = (await thread(ids.get(key)))?.state;
  expect(sent.did !== 'error', `typed to ${key} while it was ${state}: ${sent.message}`);
}

// ---- 4. Wait for every session, then close from the deepest level up
log('4. waiting for every session to finish its turn');
for (const [key, id] of ids) {
  const t = await settled(id);
  if (!t) expect(false, `${key} never finished its turn`);
}
watching = false;
await watcher;
const byDepth = [...ids.keys()].sort((a, b) => depthOf.get(b) - depthOf.get(a));
log('5. closing threads, deepest first');
for (const key of byDepth) {
  if (depthOf.get(key) === 0) continue; // the lines of work stay open, as the operator leaves them
  const t = await thread(ids.get(key));
  if (!t || t.state === 'done') continue;
  await beat();
  const closed = await say('/done', ids.get(key));
  expect(closed.did === 'changed', `closed ${key}: ${closed.message}`);
}

// ---- 6. What is left to look at, and whether any work was lost
const all = await threads();
const mine = new Set(ids.values());
const extra = all.filter((t) => !mine.has(t.id) && t.owner !== 'mycroft');
const deepest = Math.max(...depthOf.values());
log(`6. ${ids.size} threads made by the run, ${extra.length} more proposed by sessions, deepest level ${deepest + 1}`);
const outline = (key, indent) => {
  const t = all.find((x) => x.id === ids.get(key));
  log(`   ${'  '.repeat(indent)}${indent ? (t?.relation === 'blocking' ? '⤷ waited on: ' : '⤷ aside: ') : ''}${t?.title ?? key} [${t?.state ?? '?'}]`);
  for (const [k, p] of parentOf) if (p === key) outline(k, indent + 1);
};
for (const lane of lanes) outline(lane.key, 0);

git(seed, 'pull', '-q', 'origin', 'main');
const journal = fs.readFileSync(path.join(seed, 'journal.txt'), 'utf8').split('\n').filter(Boolean);
const missing = [...ids.keys()].filter((k) => !journal.includes(k));
const twice = journal.filter((l, i) => journal.indexOf(l) !== i);
expect(missing.length === 0, `every thread's line is on main (${journal.length - 1} of ${ids.size}${missing.length ? `; missing: ${missing.join(', ')}` : ''})`);
expect(twice.length === 0, `no line landed twice${twice.length ? `: ${twice.join(', ')}` : ''}`);
const merges = git(seed, 'log', '--merges', '--oneline').split('\n').filter(Boolean).length;
log(`   main has ${git(seed, 'rev-list', '--count', 'HEAD').trim()} commits, ${merges} of them merges made to get past another thread's change`);
expect(deepest >= 3, `threads nested at least four levels deep (${deepest + 1})`);
for (const lane of lanes) {
  const t = all.find((x) => x.id === ids.get(lane.key));
  expect(t && t.state !== 'done', `${lane.key} is still open, as its operator left it`);
}

if (pace > 0) log(`paced: ${pace}s held before each step`);
log(failures.length === 0 ? 'ALL PASSED' : `${failures.length} FAILED:\n  - ${failures.join('\n  - ')}`);
process.exit(failures.length === 0 ? 0 : 1);
