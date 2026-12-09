// Spike: receives Claude Code hook events over HTTP and appends them to events.jsonl.
import http from 'node:http';
import fs from 'node:fs';
const LOG = new URL('./events.jsonl', import.meta.url).pathname;
const PORT = Number(process.env.PORT ?? 4577);
http.createServer((req, res) => {
  let buf = '';
  req.on('data', (c) => (buf += c));
  req.on('end', () => {
    let body; try { body = JSON.parse(buf); } catch { body = { raw: buf }; }
    fs.appendFileSync(LOG, JSON.stringify({ t: new Date().toISOString(), path: req.url, body }) + '\n');
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end('{}');
  });
}).listen(PORT, '127.0.0.1', () => console.log(`receiver on ${PORT}`));
