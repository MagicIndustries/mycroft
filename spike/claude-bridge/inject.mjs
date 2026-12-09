// Spike: post a plain-text message into a running Claude Code session's inbox socket.
// usage: node inject.mjs <session_id> <message>
import net from 'node:net';
import fs from 'node:fs';
const [sid, ...rest] = process.argv.slice(2);
const events = fs.readFileSync(new URL('./events.jsonl', import.meta.url), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
const start = events.filter((e) => e.path === '/hook/SessionStart' && e.body.session_id?.startsWith(sid)).pop();
if (!start) { console.error('no SessionStart for', sid); process.exit(1); }
const { messaging_socket: sock, messaging_token: token } = start.body;
const c = net.createConnection(sock, () => {
  c.write(JSON.stringify({ type: 'auth', token }) + '\n');
  c.write(rest.join(' ') + '\n');
  c.end();
});
c.on('data', (d) => console.log('reply:', d.toString()));
c.on('error', (e) => { console.error('socket error', e.message); process.exit(2); });
c.on('close', () => console.log('sent to', sock));
