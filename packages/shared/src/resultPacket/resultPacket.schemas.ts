import { z } from 'zod';
import { RESULT_PACKET_KIND } from './resultPacket.constants.js';
import {
  ResultPacketSchemaBase,
  ResultPacketPublicSchemaBase,
  ResultPacketCreateSchemaBase,
  ResultPacketUpdateSchemaBase,
  ResultPacketQuerySchemaBase,
} from './resultPacket.schemas.base.js';

// Owned forever — hodor never touches this file. Every import site uses these
// names, so overriding here wins everywhere (e.g. ResultPacketSchemaBase.extend({...})).

// A result packet is the one contract by which a thread's work says where it
// stands: an agent session through report_result, or Mycroft's own code (the
// done gate, a plan). The thread that waits on it reads it from the store
// (read_packets) rather than having the text relayed into its conversation.
//
// The summary is what is shown first. Short is the default, never a rule:
// findings, data and guidance the parent needs go in `body` or `details`
// whatever their length (the operator, 2026-12-27: wording such as "a
// two-line summary" must never become a rule that drops richer results).

/** Something a thread produced that can be opened: a file, a page, a pull request. */
export const PacketOutputSchema = z.object({
  label: z.string().trim().min(1).max(200),
  /** A path on this machine or an address. */
  at: z.string().trim().min(1).max(2000),
});

/** One check that ran against the work (CI job, test suite, render). */
export const PacketCheckSchema = z.object({
  name: z.string().trim().min(1).max(200),
  state: z.enum(['passed', 'failed', 'pending', 'skipped']),
  url: z.string().max(2000).optional(),
});

/** The structured part of a packet. Every field is optional; unknown fields are refused. */
export const PacketDetailsSchema = z
  .object({
    /** What was changed, one line each. */
    changes: z.array(z.string().trim().min(1)).max(100).optional(),
    /** What was found out: the substance of research or review. */
    findings: z.array(z.string().trim().min(1)).max(200).optional(),
    /** What the work needs answered before it can go on or be finished. */
    questions: z.array(z.string().trim().min(1)).max(20).optional(),
    outputs: z.array(PacketOutputSchema).max(50).optional(),
    checks: z.array(PacketCheckSchema).max(100).optional(),
    branch: z.string().trim().min(1).max(255).optional(),
    pr: z.object({ number: z.number().int().positive(), url: z.string().max(2000) }).optional(),
    /** What should happen next, when the work knows. */
    next: z.string().trim().min(1).max(4000).optional(),
    /** Which part of Mycroft wrote a code packet ('delivery', 'plan'). */
    about: z.string().trim().min(1).max(64).optional(),
  })
  .strict();
export type PacketDetails = z.infer<typeof PacketDetailsSchema>;

const details = PacketDetailsSchema.nullable();

export const ResultPacketSchema = ResultPacketSchemaBase.extend({ details });
export type ResultPacket = z.infer<typeof ResultPacketSchema>;

export const ResultPacketPublicSchema = ResultPacketPublicSchemaBase;
export type ResultPacketPublic = z.infer<typeof ResultPacketPublicSchema>;

export const ResultPacketCreateSchema = ResultPacketCreateSchemaBase.extend({
  summary: z.string().trim().min(1),
  details,
});
export type ResultPacketCreate = z.infer<typeof ResultPacketCreateSchema>;

export const ResultPacketUpdateSchema = ResultPacketUpdateSchemaBase.extend({
  details: details.optional(),
});
export type ResultPacketUpdate = z.infer<typeof ResultPacketUpdateSchema>;

export const ResultPacketQuerySchema = ResultPacketQuerySchemaBase;
export type ResultPacketQuery = z.infer<typeof ResultPacketQuerySchema>;

/** What a session sends with report_result: the packet without what Mycroft fills in itself. */
export const PacketReportSchema = z.object({
  from: z.string().min(1),
  kind: z.enum(RESULT_PACKET_KIND).default('result'),
  summary: z.string().trim().min(1),
  body: z.string().trim().min(1).optional(),
  details: PacketDetailsSchema.optional(),
});
export type PacketReport = z.infer<typeof PacketReportSchema>;

/** A session asking for packets from the store: a thread's own, or with those of the threads under it. */
export const PacketReadSchema = z.object({
  from: z.string().min(1),
  /** The thread to read; the asking session's own thread when left out. */
  thread_id: z.coerce.number().int().optional(),
  /** Also the packets of every thread split out of it (the default), or only its own. */
  children: z.boolean().default(true),
  kinds: z.array(z.enum(RESULT_PACKET_KIND)).optional(),
});
export type PacketRead = z.infer<typeof PacketReadSchema>;

export const PacketReadResultSchema = z.object({
  packets: z.array(
    ResultPacketSchema.pick({
      id: true,
      thread_id: true,
      kind: true,
      source: true,
      summary: true,
      body: true,
      details: true,
      createdAt: true,
    }).extend({ thread: z.string() }),
  ),
});
export type PacketReadResult = z.infer<typeof PacketReadResultSchema>;
