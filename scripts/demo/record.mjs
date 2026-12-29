// Records the demo: a stream-of-consciousness session at Mycroft's console.
//
//   node scripts/demo/record.mjs [--out <dir>] [--no-preroll]
//
// Before the camera rolls, six long-running workstreams are typed at Mycroft
// through the API and left to get going. Then a browser signs in, and the
// rest is typed and keyed into the real console, as the operator would: new
// thoughts at the general line, notes, answers, an approval, a split
// accepted with Tab, moving between threads. A badge in the corner shows each
// key or click, and a caption says what is happening. Playwright records the
// page; ffmpeg turns it into an mp4.
//
// Needs the demo instance (instance.sh rebuild; node setup.mjs) and Playwright,
// found through PLAYWRIGHT_DIR (default ~/.mycroft/dev/demo-tools).
import { execFileSync, spawn } from 'node:child_process';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mkdirSync, readdirSync, renameSync } from 'node:fs';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { API, CONSOLE, login, overview, say, sleep, until } from './api.mjs';
import { threadNamed } from './scenario.mjs';

const require = createRequire(join(process.env.PLAYWRIGHT_DIR || join(homedir(), '.mycroft/dev/demo-tools'), 'package.json'));
const { chromium } = require('playwright');
const argv = process.argv.slice(2);
const out = argv.includes('--out') ? argv[argv.indexOf('--out') + 1] : join(homedir(), '.mycroft-demo', 'video');
mkdirSync(out, { recursive: true });
const W = 1600;
const H = 1000;

// The workstreams already going when the camera rolls: [the operator's name for it, what is typed].
const PREROLL = [
  ['Brickieverse navigation', 'Brickieverse navigation: let players move between Brickieverse rooms - door taps and swipes in the app, with the room graph coming from core'],
  ['Lemoji pipeline', 'Lemoji pipeline for the Emagineer platform: render, check and upload every lemoji face in one run'],
  ['Production Legacy Data Import', 'Production legacy data import in emagineer-core: bring users and their builds across from the old backend into the hub'],
  ['Butler and modular personality', 'Butler and modular personality for Mycroft: split the personality into traits that combine per context'],
  ['Screen layout cleanup', 'Screen layout cleanup in emagineerRN: move every screen onto the shared Screen frame, one safe-area rule'],
  ['On-Device Brickie Pipeline', 'On-device Brickie pipeline for the Emagineer platform: run the brickie scan model on the phone instead of the server'],
];

/** The heading a thread is listed under, as the console works it out. */
const headingOf = (t) => t.headline ?? t.project ?? null;
/** Each named thread's filing, as checked: what it should be under and what Mycroft filed it under. */
const filings = [];
/** Gives a new thread the operator's name for it, and checks where Mycroft filed it. */
async function nameAndCheck(thread, name) {
  if (thread.title !== name) await say(`/title ${name}`, thread.id);
  const want = threadNamed(name)?.under ?? null;
  // Staying unfiled is only seen by waiting long enough for a filing not to come.
  if (!want) await sleep(8000);
  // Filing can follow naming by a moment.
  const got = await until(
    (o) => {
      const t = o.threads.find((x) => x.id === thread.id);
      return t && headingOf(t) === want ? t : null;
    },
    { within: want ? 20_000 : 4_000, what: `filing of ${name}` },
  ).catch(() => null);
  const t = got ?? (await overview()).threads.find((x) => x.id === thread.id) ?? thread;
  filings.push({ name, want, got: headingOf(t) });
  return { ...t, title: name };
}

const mine = (o) => o.threads.filter((t) => t.owner !== 'mycroft');

async function preroll() {
  for (const [name, line] of PREROLL) {
    const before = new Set(mine(await overview()).map((t) => t.id));
    await say(line);
    const made = await until((o) => mine(o).find((t) => !before.has(t.id) && t.parent_id === null && ['running', 'idle', 'done', 'needs_you'].includes(t.state)), {
      within: 90_000,
      what: `the thread for ${name}`,
    });
    await nameAndCheck(made, name);
  }
  // Going: every one has a thread, and the navigation thread has split its parts out.
  await until((o) => mine(o).length >= PREROLL.length + 2, { within: 240_000, what: 'the workstreams to start' });
  await sleep(20_000);
}

// The overlay: a caption at the top and a badge for each key or click.
const OVERLAY = () => {
  const make = () => {
    if (document.getElementById('demo-caption')) return;
    const style = document.createElement('style');
    style.textContent = `
      #demo-caption{position:fixed;top:14px;left:50%;transform:translateX(-50%);z-index:2147483647;
        background:rgba(20,16,36,.92);color:#f2eefe;font:600 19px/1.3 Inter,system-ui,sans-serif;padding:10px 20px;
        border-radius:12px;border:1px solid #a47bff;box-shadow:0 8px 30px rgba(0,0,0,.4);max-width:70vw;text-align:center;
        transition:opacity .3s;pointer-events:none}
      #demo-keys{position:fixed;right:24px;bottom:110px;z-index:2147483647;display:flex;flex-direction:column;gap:8px;
        align-items:flex-end;pointer-events:none}
      .demo-key{background:#a47bff;color:#150d26;font:700 20px/1 'JetBrains Mono',ui-monospace,monospace;padding:12px 16px;
        border-radius:10px;box-shadow:0 6px 24px rgba(164,123,255,.5);animation:demo-pop .18s ease-out;transition:opacity .4s}
      .demo-key small{display:block;font:500 13px Inter,system-ui,sans-serif;margin-top:4px;opacity:.85}
      @keyframes demo-pop{from{transform:scale(.7);opacity:0}to{transform:scale(1);opacity:1}}
      .demo-click{position:fixed;width:34px;height:34px;margin:-17px 0 0 -17px;border-radius:50%;border:3px solid #a47bff;
        z-index:2147483647;pointer-events:none;animation:demo-ring .6s ease-out forwards}
      @keyframes demo-ring{from{transform:scale(.4);opacity:1}to{transform:scale(1.6);opacity:0}}
      .demo-spot{position:fixed;z-index:2147483646;pointer-events:none;border:3px solid #ffd166;border-radius:8px;
        box-shadow:0 0 0 5px rgba(255,209,102,.25),0 0 24px rgba(255,209,102,.5);animation:demo-pop .25s ease-out;transition:opacity .5s}`;
    document.head.appendChild(style);
    const cap = document.createElement('div');
    cap.id = 'demo-caption';
    cap.style.opacity = '0';
    document.body.appendChild(cap);
    const keys = document.createElement('div');
    keys.id = 'demo-keys';
    document.body.appendChild(keys);
  };
  window.__demo = {
    caption(text) {
      make();
      const cap = document.getElementById('demo-caption');
      cap.textContent = text;
      cap.style.opacity = text ? '1' : '0';
    },
    key(label, note) {
      make();
      const el = document.createElement('div');
      el.className = 'demo-key';
      el.innerHTML = `${label}${note ? `<small>${note}</small>` : ''}`;
      document.getElementById('demo-keys').appendChild(el);
      setTimeout(() => (el.style.opacity = '0'), 1800);
      setTimeout(() => el.remove(), 2300);
    },
    spot(x, y, w, h) {
      make();
      const el = document.createElement('div');
      el.className = 'demo-spot';
      Object.assign(el.style, { left: `${x - 4}px`, top: `${y - 3}px`, width: `${w + 8}px`, height: `${h + 6}px` });
      document.body.appendChild(el);
      setTimeout(() => (el.style.opacity = '0'), 4000);
      setTimeout(() => el.remove(), 4600);
    },
    click(x, y) {
      make();
      const el = document.createElement('div');
      el.className = 'demo-click';
      el.style.left = `${x}px`;
      el.style.top = `${y}px`;
      document.body.appendChild(el);
      setTimeout(() => el.remove(), 700);
    },
  };
};

async function main() {
  // Both halves must answer before anything is started. The console's dev
  // server is started here when it is not already running, and stopped after.
  const answers = () => fetch(`${CONSOLE}/login`).then((r) => r.ok).catch(() => false);
  let vite = null;
  if (!(await answers())) {
    vite = spawn('pnpm', ['exec', 'vite', '--port', new URL(CONSOLE).port, '--strictPort'], {
      cwd: join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'packages', 'client'),
      env: { ...process.env, API_PORT: new URL(API).port },
      stdio: 'ignore',
    });
    for (let i = 0; i < 60 && !(await answers()); i++) await sleep(1000);
    if (!(await answers())) throw new Error(`the demo console did not start at ${CONSOLE}`);
  }
  process.on('exit', () => vite?.kill());
  await overview();
  if (!argv.includes('--no-preroll')) {
    console.log('pre-roll: starting the long-running workstreams');
    await preroll();
  }
  const browser = await chromium.launch();
  // Signed in off camera.
  const auth = await browser.newContext({ viewport: { width: W, height: H } });
  const p0 = await auth.newPage();
  await p0.goto(`${CONSOLE}/login`);
  const { email, password } = login();
  await p0.getByLabel('Email').fill(email);
  await p0.getByLabel('Password').fill(password);
  await p0.getByRole('button', { name: 'Sign in' }).click();
  await p0.waitForURL(/\/console/);
  const state = await auth.storageState();
  await auth.close();

  const ctx = await browser.newContext({
    viewport: { width: W, height: H },
    storageState: state,
    recordVideo: { dir: out, size: { width: W, height: H } },
  });
  await ctx.addInitScript(OVERLAY);
  const page = await ctx.newPage();
  await page.goto(`${CONSOLE}/console`);
  await page.waitForTimeout(3000);

  const caption = (text) => page.evaluate((t) => window.__demo.caption(t), text);
  const badge = (label, note) => page.evaluate(([l, n]) => window.__demo.key(l, n), [label, note]);
  const prompt = () => page.getByLabel(/^Prompt for /);
  const press = async (combo, label, note) => {
    await badge(label, note);
    await page.keyboard.press(combo);
    await page.waitForTimeout(700);
  };
  const type = async (text, { enter = true } = {}) => {
    await prompt().click();
    await page.keyboard.type(text, { delay: 28 });
    if (enter) {
      await page.waitForTimeout(500);
      await press('Enter', '⏎', 'send');
    }
  };
  const clickOn = async (locator, label) => {
    const box = await locator.boundingBox();
    if (box) await page.evaluate(([x, y]) => window.__demo.click(x, y), [box.x + box.width / 2, box.y + box.height / 2]);
    await badge('Click', label);
    await locator.click();
    await page.waitForTimeout(800);
  };
  const general = async () => {
    for (let i = 0; i < 3; i++) {
      const label = (await prompt().getAttribute('aria-label').catch(() => null)) ?? (await page.locator('label', { hasText: /^Prompt for / }).first().textContent().catch(() => '')) ?? '';
      if (/^Prompt for mycroft/.test(label) && i > 0) return;
      await prompt().click();
      await press('Escape', 'Esc', 'back to the general line');
    }
  };
  const railRow = (title) =>
    page.locator('nav[aria-label="Threads"] li', { has: page.locator('button', { hasText: title.slice(0, 30) }) }).first();
  /** Brings a thread's row in the list into view and rings it, with its heading. */
  const spotlight = async (title) => {
    const row = railRow(title);
    if (!(await row.count())) return false;
    await row.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'smooth' })).catch(() => undefined);
    await page.waitForTimeout(700);
    const box = await row.boundingBox().catch(() => null);
    if (box) await page.evaluate(([x, y, w, h]) => window.__demo.spot(x, y, w, h), [box.x, box.y, box.width, box.height]);
    const heading = row.locator('xpath=ancestor::section[1]/header');
    const hb = await heading.boundingBox().catch(() => null);
    if (hb) await page.evaluate(([x, y, w, h]) => window.__demo.spot(x, y, w, h), [hb.x, hb.y, hb.width, hb.height]);
    return true;
  };
  /** Where a thread is filed, as its heading says it. */
  const filedAs = (t) => (t.headline ? `${t.headlineWithin ? `${t.headlineWithin} › ` : ''}${t.headline}` : t.project);
  /** A new thought at the general line; waits until Mycroft has opened and filed its thread, and shows where. */
  const thought = async (name, text) => {
    await general();
    const before = new Set(mine(await overview()).map((t) => t.id));
    await type(text);
    const fresh = (o) => mine(o).find((t) => !before.has(t.id) && t.parent_id === null && ['running', 'idle', 'done', 'needs_you'].includes(t.state));
    let made = await until(fresh, { within: 60_000, what: 'the new thread' }).catch(() => null);
    if (made) made = await nameAndCheck(made, name);
    if (made) {
      await caption(
        filedAs(made)
          ? `"${made.title}" filed under ${filedAs(made)}`
          : `"${made.title}": no project fits, so it stays unfiled, under "No project yet"`,
      );
      await pause(1);
      await spotlight(made.title);
    }
    await pause(5);
  };
  /** With the needs list open, move to the item whose text matches, then take its first choice. */
  const answerNeed = async (match, choiceLabel) => {
    await press('Alt+KeyN', '⌥N', 'needs-you list');
    await page.waitForTimeout(1200);
    for (let i = 0; i < 10; i++) {
      const focused = page.locator('section[aria-label="Needs you"] li[aria-current="true"]');
      const text = (await focused.textContent().catch(() => '')) ?? '';
      if (match.test(text)) break;
      await press('ArrowDown', '↓', 'next item');
    }
    await press('Alt+Digit1', '⌥1', choiceLabel);
    await page.waitForTimeout(1500);
  };
  const threadTitled = async (test, within = 90_000) =>
    until((o) => mine(o).find(test), { within, what: 'a thread' });
  const openThread = async (title, label) => {
    const row = page.locator('nav[aria-label="Threads"] button', { hasText: title.slice(0, 30) }).first();
    await row.scrollIntoViewIfNeeded().catch(() => undefined);
    await clickOn(row, label ?? 'open thread');
  };
  const pause = (s) => page.waitForTimeout(s * 1000);

  let failed = null;
  try {
    // --- The story ---
    await caption('Mycroft: six workstreams already running across emagineer-core, the app, Mycroft and mdhatter');
    await pause(7);
    await caption('Threads are filed under their initiatives on the left. Sessions split work out as they go.');
    await pause(6);

    await caption('A new thought, typed straight at Mycroft. No project, no folder, no session to pick.');
    await thought('Research: Brickie Character auto-rigging', 'Research: Brickie character auto-rigging. How could we rig brick-built characters automatically for Brickieverse animation?');
    await pause(4);

    await general();
    await caption('A passing thought, kept without stopping work');
    await type('/note lymphatic drainage might tie into the burnout fatigue. Look at that later.');
    await pause(4);

    await caption('The navigation thread asked something. Answer it from the needs-you list.');
    await answerNeed(/unlocked|doors/i, 'Show them locked');
    await pause(3);

    const nav = await threadTitled((t) => t.parent_id === null && /room|navigat/i.test(t.title));
    await caption('Into the Brickieverse navigation thread: its parts were split out to core and the app');
    await openThread(nav.title, 'open thread');
    const more = page.locator('nav[aria-label="Threads"] button', { hasText: /\d+ more/ }).first();
    if (await more.count()) {
      await caption('The threads it split out sit under it, each a conversation of its own');
      await clickOn(more, 'show what is under it');
      for (const child of mine(await overview()).filter((t) => t.parent_id === nav.id)) await spotlight(child.title);
    }
    await pause(6);
    await caption('Keep typing. When a line is really separate work, Mycroft suggests a split.');
    await type('the hub room editor will also need a door placement tool, so designers can place the exits between rooms', { enter: false });
    const nudged = await page
      .getByText(/Tab takes it/)
      .waitFor({ timeout: 20_000 })
      .then(() => true)
      .catch(() => false);
    if (nudged) {
      await pause(4);
      await caption('Tab takes the suggestion: a thread of its own, filed with the rest');
      await press('Tab', 'Tab', 'split it out');
      await pause(2);
      // The line goes with it to the new thread, to send.
      if (((await prompt().inputValue().catch(() => '')) ?? '').trim()) await press('Enter', '⏎', 'send');
      const door = await threadTitled((t) => /door placement/i.test(t.title), 60_000).catch(() => null);
      if (door) {
        await caption(`Split out as "${door.title}", under the navigation thread and filed under ${filedAs(door) ?? 'its parent'}`);
        await spotlight(door.title);
      }
    } else {
      await press('Enter', '⏎', 'send');
    }
    await pause(6);

    await caption('A session wants to upload to the render bucket. That needs your approval.');
    await until((o) => (o.needsYou ?? []).some((n) => JSON.stringify(n).includes('gsutil')), { within: 120_000, what: 'the upload approval' }).catch(() => null);
    await answerNeed(/gsutil|upload|Bash/i, 'Allow');
    await pause(3);

    await caption('The legacy import is blocked on a decision about duplicate accounts');
    await until((o) => (o.needsYou ?? []).some((n) => JSON.stringify(n).includes('312')), { within: 120_000, what: 'the import question' }).catch(() => null);
    await answerNeed(/312|duplicate/i, 'Merge into the newest');
    await pause(4);

    await caption('More thoughts, as they come. Each one lands in the right place.');
    await pause(2);
    await thought('Research: Autism Burnout & Lymphatic Issues', 'Research: autism burnout and lymphatic issues. What does the research actually say?');
    await thought('Research: Furniture Placement Game UX best practices and successful examples', 'Research: furniture placement game UX, best practices and successful examples of games that do it well');
    await thought('Rich Text Editor Controls', 'Rich text editor controls for mdhatter: a formatting toolbar for the editor');
    await thought('Web Clipper', 'A web clipper for Mycroft, so I can save a page or a selection as a note');
    await general();
    await caption('Another note, mid-flow');
    await type('/note knowledge base: clips, notes and research results should be one kind of item, linked by sphere');
    await pause(3);
    await thought('Knowledgebase', 'Knowledgebase for Mycroft: draft the data model for items with a purpose and a sphere');

    await caption('Moving between threads from the keyboard');
    for (let i = 0; i < 4; i++) {
      await press('Alt+ArrowDown', '⌥↓', 'next thread');
      await pause(3);
    }

    const lemoji = await threadTitled((t) => /lemoji/i.test(t.title)).catch(() => null);
    if (lemoji) {
      await caption('Back to the lemoji pipeline with a follow-up');
      await openThread(lemoji.title);
      await type('and read the palette from the set instead of hard-coding it');
      await pause(8);
    }

    await general();
    await caption('Everything filed by initiative, rabbit holes in their own threads, nothing lost');
    const rail = page.locator('nav[aria-label="Threads"]');
    await rail.evaluate((el) => el.scrollTo({ top: 0, behavior: 'smooth' }));
    await pause(3);
    const tall = await rail.evaluate((el) => el.scrollHeight - el.clientHeight);
    for (let at = 0; at < tall; at += 120) {
      await rail.evaluate((el, y) => el.scrollTo({ top: y, behavior: 'smooth' }), at + 120);
      await pause(0.8);
    }
    await pause(4);
    await rail.evaluate((el) => el.scrollTo({ top: 0, behavior: 'smooth' }));
    await pause(4);
    await caption('');
    await pause(1);
  } catch (e) {
    failed = e;
    console.error('the story stopped early:', e.message);
  }

  const video = page.video();
  await ctx.close();
  await browser.close();
  const webm = await video.path();
  const now = new Date();
  const stamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}-${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}`;
  const mp4 = join(out, `mycroft-demo-${stamp}.mp4`);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', webm, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '22', '-movflags', '+faststart', mp4]);
  renameSync(webm, join(out, `mycroft-demo-${stamp}.webm`));
  console.log(`video: ${mp4}`);
  const o = await overview();
  console.log('threads at the end:');
  for (const t of mine(o)) console.log(`  ${t.id}${t.parent_id ? ` (under ${t.parent_id})` : ''} ${t.title} [${t.state}] ${filedAs(t) ?? '(unfiled)'}`);
  // The test: every named thread under the heading it should be under.
  const wrong = filings.filter((f) => f.want !== f.got);
  console.log(`filing: ${filings.length - wrong.length} of ${filings.length} as expected`);
  for (const f of wrong) console.log(`  WRONG ${f.name}: wanted ${f.want ?? '(unfiled)'}, got ${f.got ?? '(unfiled)'}`);
  if (failed || wrong.length > 0 || filings.length < PREROLL.length + 6) process.exitCode = 1;
  vite?.kill();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
