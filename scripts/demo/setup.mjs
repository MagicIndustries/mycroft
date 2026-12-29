// Makes the demo instance ready: room for many sessions at once. The projects
// the work is filed under are the ones the demo database was copied with
// (Brickieverse, Emagineer platform, mycroft, mdhatter, emagineerRN,
// emagineer-core). Safe to run again.
import { call } from './api.mjs';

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

console.log('setup done');
