import { defineApi } from '@hodor/core';
import { routers } from './routers.gen.js';

// Routers wire themselves: any *.router.ts in this package lands in
// routers.gen.ts via hodor sync (or the dev watcher). Raw Fastify needs
// (e.g. @fastify/multipart) go in an optional plugin: escape hatch.

export const nodeApi = defineApi({
  name: 'node',
  prefix: '/node',
  routers: [...routers],
});
