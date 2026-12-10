import { createServer } from '@hodor/core';
import { events } from '@app/domain/events.js';
import { consumers } from '@app/domain/consumers.gen.js';
import { resolveActor } from '@app/domain/auth/auth.actor.js';
import { sockets } from './sockets.js';
import { config } from '../hodor.config.js';
import { controlApi } from '@app/api-control';
import { nodeApi } from '@app/api-node';

// APIs are developer-named surfaces: `hodor add api <name>` scaffolds one and
// wires its import + mount here. HODOR_APIS / HODOR_CONSUMERS narrow what
// this process runs (one codebase, N topologies).
const server = await createServer(config, {
  apis: [controlApi, nodeApi],
  consumers: [...consumers],
  bus: events,
  resolveActor,
  // Live push (websockets spec): sockets.ts declares which AppEvents fan
  // out to browsers; GET <prefix>/socket mounts on every API prefix.
  sockets,
});
await server.listen({ port: config.server.port, host: config.server.host });
console.log(`${config.server.name} listening on :${config.server.port}`);
