// Makes the demo instance ready: room for many sessions at once, and the
// initiatives the made-up work is filed under. Safe to run again.
import { call } from './api.mjs';
import { INITIATIVES } from './scenario.mjs';

const list = async (path) => {
  const out = [];
  for (let page = 1; ; page++) {
    const r = await call('GET', `${path}?page=${page}&pageSize=100`);
    out.push(...r.items);
    if (out.length >= r.total || r.items.length === 0) return out;
  }
};

// The demo runs a dozen sessions together; the limits Mycroft would hold them at
// are for real work on a shared machine, not for a played demo.
for (const limit of await list('/workLimits')) {
  const patch =
    limit.kind === 'sessions_working'
      ? { amount: 40 }
      : limit.kind === 'sessions_per_thread'
        ? { amount: 8 }
        : limit.kind.startsWith('node_')
          ? { status: 'retired' }
          : null;
  if (patch && (patch.amount !== limit.amount || (patch.status && patch.status !== limit.status)))
    await call('PATCH', `/workLimits/${limit.id}`, patch);
}

const projects = await list('/projects');
for (const want of INITIATIVES) {
  if (projects.some((p) => p.name === want.name)) continue;
  const parent = projects.find((p) => p.name === want.partOf);
  const made = await call('POST', '/projects', {
    name: want.name,
    kind: 'initiative',
    parent_id: parent?.id ?? null,
    description: `Demo initiative (made-up work), part of ${want.partOf}.`,
    organisation_id: null,
    aliases: null,
  });
  projects.push(made);
  console.log(`made initiative ${made.name} (${made.id}) under ${parent?.name ?? 'nothing'}`);
}
console.log('setup done');
