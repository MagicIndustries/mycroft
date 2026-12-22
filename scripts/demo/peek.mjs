// Prints the demo's threads and what needs the operator. `node peek.mjs [waitSeconds]`.
import { overview, sleep } from './api.mjs';
await sleep(Number(process.argv[2] || 0) * 1000);
const o = await overview();
for (const t of o.threads.filter((t) => t.owner !== 'mycroft'))
  console.log([t.id, t.parent_id, t.title, t.state, t.purpose, (t.links ?? []).map((l) => l.name).join('/')].join(' | '));
console.log('needs:', JSON.stringify((o.needsYou ?? []).map((n) => ({ kind: n.kind, title: n.title ?? n.thread_title, q: n.question?.question })), null, 0));
