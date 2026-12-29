import { describe, expect, it } from 'vitest';
import { makeToldMycroft, type UnreadMessage } from './toldMycroft.js';

interface Session {
  id: number;
}

/** A store of messages to Mycroft as the table keeps them, and a hub over it. */
function setUp(stored: (UnreadMessage & { status: 'queued' | 'delivered' })[] = []) {
  const failures: number[] = [];
  const hub = makeToldMycroft<Session>({
    markRead: async (id) => {
      const row = stored.find((m) => m.id === id);
      if (row) row.status = 'delivered';
    },
    findUnread: async () => stored.filter((m) => m.status === 'queued'),
    sessionOf: async (id) => (id === 404 ? undefined : { id }),
    failed: (id) => {
      failures.push(id);
    },
  });
  return { hub, stored, failures };
}

const waiting = (id: number, from: number | null = 7) => ({
  id,
  fromSession_id: from,
  body: `message ${id}`,
  status: 'queued' as const,
});

/** A promise and the means to settle it from outside. */
function gate() {
  let open: () => void = () => undefined;
  const closed = new Promise<void>((resolve) => {
    open = resolve;
  });
  return { open, closed };
}

describe('a message a session sends to Mycroft', () => {
  it('is marked as read only once everyone who acts on it has finished', async () => {
    const { hub, stored } = setUp([waiting(1)]);
    const g = gate();
    const heard: string[] = [];
    hub.on(async (_s, m) => {
      await g.closed;
      heard.push(m.text);
    });
    const telling = hub.tell({ id: 7 }, { id: 1, text: 'message 1' });
    await Promise.resolve();
    expect(stored[0]?.status).toBe('queued');
    g.open();
    expect(await telling).toBe(true);
    expect(heard).toEqual(['message 1']);
    expect(stored[0]?.status).toBe('delivered');
  });

  it('that a restart left unread is handed over when the server starts, once', async () => {
    // Stored by the server that went down: nothing in this one's memory.
    const { hub, stored } = setUp([waiting(1), waiting(2)]);
    const heard: number[] = [];
    hub.on(async (s, m) => {
      expect(s).toEqual({ id: 7 });
      heard.push(m.id);
    });
    expect(await hub.unread()).toBe(2);
    expect(heard).toEqual([1, 2]);
    expect(stored.map((m) => m.status)).toEqual(['delivered', 'delivered']);
    // The check that runs every minute finds nothing more to do.
    expect(await hub.unread()).toBe(0);
    expect(heard).toEqual([1, 2]);
  });

  it('that is being acted on is not handed over again by a check that runs meanwhile', async () => {
    const { hub, stored } = setUp([waiting(1)]);
    const g = gate();
    let times = 0;
    hub.on(async () => {
      times += 1;
      await g.closed;
    });
    const telling = hub.tell({ id: 7 }, { id: 1, text: 'message 1' });
    // Still waiting on record, and in hand.
    expect(await hub.unread()).toBe(0);
    expect(await hub.tell({ id: 7 }, { id: 1, text: 'message 1' })).toBe(false);
    g.open();
    await telling;
    expect(times).toBe(1);
    expect(stored[0]?.status).toBe('delivered');
  });

  it('whose handling failed stays unread, and is not tried again by this process', async () => {
    const { hub, stored, failures } = setUp([waiting(1)]);
    let times = 0;
    hub.on(async () => {
      times += 1;
      throw new Error('no');
    });
    expect(await hub.unread()).toBe(1);
    expect(stored[0]?.status).toBe('queued');
    expect(failures).toEqual([1]);
    expect(await hub.unread()).toBe(0);
    expect(times).toBe(1);
    // The next start is another process: it tries once more.
    const next = makeToldMycroft<Session>({
      markRead: async () => {
        (stored[0] as { status: string }).status = 'delivered';
      },
      findUnread: async () => stored.filter((m) => m.status === 'queued'),
      sessionOf: async (id) => ({ id }),
      failed: () => undefined,
    });
    const heard: number[] = [];
    next.on(async (_s, m) => {
      heard.push(m.id);
    });
    expect(await next.unread()).toBe(1);
    expect(heard).toEqual([1]);
    expect(stored[0]?.status).toBe('delivered');
  });

  it('is still marked as read when one listener of two has nothing to do with it', async () => {
    const { hub, stored } = setUp([waiting(1)]);
    const heard: string[] = [];
    hub.on(async () => undefined);
    hub.on(async (_s, m) => {
      heard.push(m.text);
    });
    expect(await hub.unread()).toBe(1);
    expect(heard).toEqual(['message 1']);
    expect(stored[0]?.status).toBe('delivered');
  });

  it('from a session no longer on record is marked as read and handed to nobody', async () => {
    const { hub, stored } = setUp([waiting(1, 404), waiting(2, null)]);
    let times = 0;
    hub.on(async () => {
      times += 1;
    });
    expect(await hub.unread()).toBe(0);
    expect(times).toBe(0);
    expect(stored.map((m) => m.status)).toEqual(['delivered', 'delivered']);
  });
});
