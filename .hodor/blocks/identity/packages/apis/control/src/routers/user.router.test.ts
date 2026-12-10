import Fastify from 'fastify';
import { describe, expect, it, vi } from 'vitest';

// The users router's `card` route (hodor .scratch/record-view/05): the one
// users route gated on being signed in rather than on a capability, which is
// exactly why it gets a test — it must not become an unauthenticated way to
// read users, and it must not hand out more of the row than id and email.
//
// Mocking follows page-builder.router.test.ts: a real Fastify instance with
// the router's own plugin, `requestContext` mocked to hand back a test actor,
// and core's error handler copied so response codes match production.
const actorHolder = vi.hoisted(() => ({
  actor: null as { id: number; can: (permission: string) => boolean } | null,
}));

vi.mock('@hodor/core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@hodor/core')>();
  return {
    ...actual,
    requestContext: () => ({ actor: actorHolder.actor, requestId: 'test-request' }),
  };
});

const mockController = vi.hoisted(() => ({ findById: vi.fn() }));

vi.mock('@app/domain/user/user.controller.js', () => ({ userController: mockController }));

const { HodorError } = await import('@hodor/core');
const { userRouter } = await import('./user.router.js');

const row = {
  id: 7,
  email: 'ada@example.com',
  isLocked: false,
  surfaces: ['admin'],
  createdAt: new Date('2026-01-01T00:00:00Z'),
  updatedAt: new Date('2026-01-01T00:00:00Z'),
  auditUser_id: 1,
};

async function buildApp() {
  const app = Fastify();
  // Verbatim from @hodor/core's createServer (compose/server.ts).
  app.setErrorHandler((error, _request, reply) => {
    if (error instanceof HodorError) {
      return reply
        .status(error.statusCode)
        .send({ error: { code: error.code, message: error.message } });
    }
    return reply
      .status(500)
      .send({ error: { code: 'internal', message: 'internal server error' } });
  });
  await app.register(userRouter.plugin);
  return app;
}

describe('userRouter.card', () => {
  it('refuses a request with no signed-in actor', async () => {
    actorHolder.actor = null;
    mockController.findById.mockReset().mockResolvedValue(row);
    const app = await buildApp();

    const res = await app.inject({ method: 'GET', url: '/users/7/card' });

    expect(res.statusCode).toBe(401);
    expect(mockController.findById).not.toHaveBeenCalled();
  });

  it('answers any signed-in actor, with no capability needed', async () => {
    actorHolder.actor = { id: 2, can: () => false };
    mockController.findById.mockReset().mockResolvedValue(row);
    const app = await buildApp();

    const res = await app.inject({ method: 'GET', url: '/users/7/card' });

    expect(res.statusCode).toBe(200);
    expect(JSON.parse(res.body)).toEqual({ id: 7, email: 'ada@example.com' });
  });

  it('returns only the id and email, never the rest of the row', async () => {
    actorHolder.actor = { id: 1, can: () => true };
    mockController.findById.mockReset().mockResolvedValue(row);
    const app = await buildApp();

    const res = await app.inject({ method: 'GET', url: '/users/7/card' });

    expect(Object.keys(JSON.parse(res.body)).sort()).toEqual(['email', 'id']);
  });

  it('404s for a user that does not exist', async () => {
    actorHolder.actor = { id: 2, can: () => false };
    mockController.findById.mockReset().mockResolvedValue(null);
    const app = await buildApp();

    const res = await app.inject({ method: 'GET', url: '/users/99/card' });

    expect(res.statusCode).toBe(404);
  });

  it('leaves the full user read gated on user:read', async () => {
    actorHolder.actor = { id: 2, can: () => false };
    mockController.findById.mockReset().mockResolvedValue(row);
    const app = await buildApp();

    const res = await app.inject({ method: 'GET', url: '/users/7' });

    expect(res.statusCode).toBe(403);
  });
});
