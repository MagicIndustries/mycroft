import { z } from 'zod';

/** A node and how busy it was when last read. */
export const NodeLoadViewSchema = z.object({
  machine_id: z.number().int(),
  name: z.string(),
  cores: z.number().int(),
  /** The one-minute load average as a percent of the cores. */
  loadPercent: z.number().int(),
  memoryTotalMb: z.number().int(),
  /** Null when the node's own figure could not be read. */
  memoryAvailableMb: z.number().int().nullable(),
  sessionsWorking: z.number().int(),
  readAt: z.coerce.date(),
});
export type NodeLoadView = z.infer<typeof NodeLoadViewSchema>;

/** A node's load in a few words: "load 12% · 91 of 128 GB free". */
export function nodeLoadLine(node: NodeLoadView): string {
  const gb = (mb: number) => Math.round(mb / 1024);
  const memory =
    node.memoryAvailableMb === null
      ? `${gb(node.memoryTotalMb)} GB memory`
      : `${gb(node.memoryAvailableMb)} of ${gb(node.memoryTotalMb)} GB free`;
  return `load ${node.loadPercent}% · ${memory}`;
}
