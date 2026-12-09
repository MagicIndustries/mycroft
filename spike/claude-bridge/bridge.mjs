// Spike bridge: hook receiver + session registry + message bus for Claude Code sessions.
// Delivery into a session uses documented mechanisms only:
//   - session finishing a turn: the Stop hook is held briefly; a waiting message is returned as
//     {decision:"block", reason} so the session continues with it
//   - idle session: `claude stop` then `claude --resume <id> --bg "<message>"`
import http from 'node:http';
import fs from 'node:fs';
import { execFile, execFileSync } from 'node:child_process';
const DIR = new URL('.', import.meta.url).pathname;
const LOG = DIR + 'events.jsonl';
const PORT = Number(process.env.PORT ?? 4577);
const HOLD_MS = Number(process.env.HOLD_MS ?? 25000); // placeholder: how long a finished turn waits for a reply
const sessions = new Map(); // id -> { id, title, cwd, state }
const inbox = new Map();    // id -> [{ from, text }]
const held = new Map();     // id -> { release }
const awaiting = new Set(); // ids that sent a message and are expecting a reply
const PLUGIN = process.env.MYCROFT_PLUGIN ?? '/Users/toby/dev/projects/mycroft/claude-plugin/plugins/mycroft-bridge';
const log = (path, body) => fs.appendFileSync(LOG, JSON.stringify({ t: new Date().toISOString(), path, body }) + '\n');

if (fs.existsSync(LOG)) for (const line of fs.readFileSync(LOG, 'utf8').split('\n')) {
  if (!line) continue;
  const e = JSON.parse(line);
  if (e.path.startsWith('/hook/') && e.body.session_id && e.path !== "/hook/SessionEnd" && !sessions.has(e.body.session_id)) sessions.set(e.body.session_id, { id: e.body.session_id, title: e.body.session_title ?? nameOf(e.body.session_id) ?? e.body.session_id.slice(0, 8), cwd: e.body.cwd, state: 'idle' });
  if (e.path === '/hook/SessionEnd') sessions.delete(e.body.session_id);
}
const resolve = (to) => [...sessions.values()].find((s) => s.id === to || s.id.startsWith(to) || s.title === to);
const label = (id) => sessions.get(id)?.title ?? id ?? 'mycroft';
const render = (msgs) => msgs.map((m) => `<mycroft-message from="${label(m.from)}">\n${m.text}\n</mycroft-message>`).join('\n') +
  '\nThis arrived over the Mycroft bus. Act on it; if the sender needs an answer, reply with the mycroft send_message tool.';
const take = (id) => { const m = inbox.get(id) ?? []; inbox.set(id, []); if (m.length) awaiting.delete(id); return m; };

function nameOf(id) { try { return JSON.parse(execFileSync("claude", ["agents", "--json"], { encoding: "utf8", timeout: 10000 })).find((a) => a.sessionId === id)?.name; } catch { return undefined; } }
function kindOf(id) { try { return JSON.parse(execFileSync('claude', ['agents', '--json'], { encoding: 'utf8', timeout: 10000 })).find((a) => a.sessionId === id)?.kind ?? 'gone'; } catch { return 'unknown'; } }
function wake(s) {
  const kind = kindOf(s.id);
  if (kind !== 'background') { log('/wake', { session: s.id, ok: false, out: `not woken: ${kind} session, message stays queued` }); return; } // idle session: stop it, then resume it in place with the pending messages as the prompt
  const msgs = take(s.id); if (!msgs.length) return;
  s.state = 'waking';
  execFile('claude', ['stop', s.id.slice(0, 8)], { cwd: s.cwd }, () => {
    execFile('claude', ['--resume', s.id, '--bg', render(msgs), '--name', s.title, '--plugin-dir', PLUGIN], { cwd: s.cwd },
      (err, out, errOut) => log('/wake', { session: s.id, ok: !err, out: (out + errOut).trim().split('\n')[0] }));
  });
}

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  let buf = '';
  req.on('data', (c) => (buf += c));
  req.on('end', () => {
    let body = {}; try { body = buf ? JSON.parse(buf) : {}; } catch { body = { raw: buf }; }
    const send = (obj, code = 200) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(obj)); };
    if (url.pathname.startsWith('/hook/')) {
      log(url.pathname, body);
      const ev = url.pathname.slice(6); const id = body.session_id;
      if (ev !== 'SessionEnd' && id && !sessions.has(id)) {
        body.session_title ??= nameOf(id) ?? id.slice(0, 8);
        const prev = [...sessions.values()].find((p) => p.title && p.title === body.session_title && p.id !== id);
        if (prev) { inbox.set(id, [...(inbox.get(prev.id) ?? []), ...(inbox.get(id) ?? [])]); inbox.delete(prev.id); sessions.delete(prev.id); if (awaiting.delete(prev.id)) awaiting.add(id); }
        sessions.set(id, { id, title: body.session_title ?? sessions.get(id)?.title, cwd: body.cwd, state: 'working' });
      }
      const s = sessions.get(id);
      if (ev === 'UserPromptSubmit' && s) {
        s.state = 'working';
        const m = take(id);
        if (m.length) return send({ hookSpecificOutput: { hookEventName: 'UserPromptSubmit', additionalContext: render(m) } });
      }
      if (ev === 'SessionEnd' && s && s.state !== 'waking') sessions.delete(id);
      if (ev === 'Stop' && s) {
        s.last = body.last_assistant_message;
        const deliver = () => { const m = take(id); s.state = m.length ? 'working' : 'idle'; return send(m.length ? { decision: 'block', reason: render(m) } : {}); };
        if ((inbox.get(id) ?? []).length || !awaiting.has(id)) return deliver();
        s.state = 'held';
        const timer = setTimeout(() => { held.delete(id); deliver(); }, HOLD_MS);
        held.set(id, { release: () => { clearTimeout(timer); held.delete(id); deliver(); } });
        return;
      }
      return send({});
    }
    if (url.pathname === '/mcp/hello') return send({ session: body.sessionId ?? null });
    if (url.pathname === '/send') {
      const target = resolve(body.to);
      log(url.pathname, { ...body, from: label(body.from), resolved: target?.title ?? null, targetState: target?.state ?? null });
      if (!target) return send({ delivered: false, error: `unknown session ${body.to}` }, 404);
      inbox.set(target.id, [...(inbox.get(target.id) ?? []), { from: body.from ?? 'mycroft', text: body.text }]);
      if (sessions.has(body.from)) awaiting.add(body.from);
      if (held.has(target.id)) held.get(target.id).release();
      else if (target.state === 'idle') wake(target);
      return send({ delivered: true, to: target.title, how: target.state });
    }
    if (url.pathname === '/report') { log(url.pathname, { ...body, from: label(body.from) }); return send({ ok: true }); }
    if (url.pathname === '/sessions') return send([...sessions.values()]);
    send({ error: 'not found' }, 404);
  });
}).listen(PORT, '127.0.0.1', () => console.log(`bridge on ${PORT}`));
