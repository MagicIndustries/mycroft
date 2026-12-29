import { createSystemActor, type Actor } from '@hodor/core';
import type {
  PacketDetails,
  PacketRead,
  PacketReadResult,
  PacketReport,
} from '@app/shared/resultPacket/resultPacket.schemas.js';
import { agentSessionService } from '../agentSession/agentSession.service.js';
import { authService } from '../auth/auth.service.js';
import { bridgeService } from '../bridge/bridge.service.js';
import { resultPacketService } from '../resultPacket/resultPacket.service.js';
import { threadService } from '../thread/thread.service.js';
import { packetText } from './packets.js';

// Packets from and for sessions. A session reports with report_result, which
// puts a packet in the store; any session reads packets back with
// read_packets, instead of having another thread's work relayed to it.

let system: Actor | null = null;
async function systemActor(): Promise<Actor> {
  if (!system) system = createSystemActor((await authService.seedSystem()).user_id);
  return system;
}

/** A thread and every thread split out under it, the thread first. */
async function withChildren(threadId: number): Promise<number[]> {
  const ids = [threadId];
  for (let i = 0; i < ids.length; i++)
    for (const child of await threadService.findChildren(ids[i] as number)) ids.push(child.id);
  return ids;
}

type PacketRow = Awaited<ReturnType<typeof resultPacketService.record>>;
type Session = NonNullable<Awaited<ReturnType<typeof agentSessionService.resolveLive>>>;

// Mycroft's core asks for the packets of its own workers: sessions whose
// thread is a work item's (kind `item`; core/worker.ts). Such a packet goes to
// the core and nowhere else: the core records it on the work item, ends the
// worker and tells the operator in its own words. Registered, so this file
// never imports the core.
let workPacket: ((session: Session, packet: PacketRow) => Promise<void>) | null = null;
export function onWorkPacket(
  handler: (session: Session, packet: PacketRow) => Promise<void>,
): void {
  workPacket = handler;
}

export const packetsService = {
  /**
   * A session's packet. It is also said the way sessions said things before
   * packets (a report, a progress note), so the history, the handover and the
   * closing of a finished split read it as they always have: a result closes
   * a split, a progress line is a note, and the other kinds are a message to
   * Mycroft that does not count as the result.
   */
  async report(input: PacketReport): Promise<{ id: number; packet: number | null }> {
    const session = await agentSessionService.resolveLive(input.from);
    const actor = await systemActor();
    let packet: number | null = null;
    let forCore: PacketRow | null = null;
    if (session?.thread_id != null) {
      const row = await resultPacketService.record(
        {
          thread_id: session.thread_id,
          session_id: session.id,
          kind: input.kind,
          source: 'agent',
          summary: input.summary,
          body: input.body ?? null,
          details: input.details ?? null,
        },
        actor,
      );
      packet = row.id;
      if (workPacket && (await threadService.findById(session.thread_id))?.kind === 'item')
        forCore = row;
    }
    // A worker of the core's: its packet is kept (above) and handed to the
    // core. Nothing is said on the bus, so no session anywhere is told or
    // woken by it; a progress line still shows as the worker's own note.
    if (session && forCore && workPacket) {
      if (input.kind === 'progress')
        await bridgeService.note({ from: input.from, text: input.summary.slice(0, 500) });
      await workPacket(session, forCore).catch((error) =>
        console.error('core could not take a packet', forCore?.id, error),
      );
      return { id: 0, packet };
    }
    const text = packetText(
      {
        id: packet ?? 0,
        thread_id: session?.thread_id ?? 0,
        kind: input.kind,
        summary: input.summary,
        body: input.body ?? null,
        details: (input.details ?? null) as PacketDetails | null,
      },
      true,
    );
    if (input.kind === 'progress') {
      await bridgeService.note({ from: input.from, text: input.summary.slice(0, 500) });
      return { id: 0, packet };
    }
    const said = await bridgeService.report(
      {
        kind: input.kind === 'result' ? 'result' : 'message',
        from: input.from,
        text,
      },
      'packet',
    );
    return { id: said.id, packet };
  },

  /** Packets from the store, for a session: its own thread's and those under it by default. */
  async read(input: PacketRead): Promise<PacketReadResult | null> {
    const session = await agentSessionService.resolveLive(input.from);
    const threadId = input.thread_id ?? session?.thread_id ?? null;
    if (threadId === null) return null;
    const ids = input.children ? await withChildren(threadId) : [threadId];
    const rows = await resultPacketService.findForThreads(ids, input.kinds);
    const titles = new Map<number, string>();
    for (const id of new Set(rows.map((r) => r.thread_id)))
      titles.set(id, (await threadService.findById(id))?.title ?? `thread ${id}`);
    return {
      packets: rows.map((r) => ({
        id: r.id,
        thread_id: r.thread_id,
        thread: titles.get(r.thread_id) ?? '',
        kind: r.kind,
        source: r.source,
        summary: r.summary,
        body: r.body,
        details: r.details as PacketDetails | null,
        createdAt: r.createdAt,
      })),
    };
  },
};
