import { createSystemActor, type Actor } from '@hodor/core';
import { agentSessionService } from '../agentSession/agentSession.service.js';
import { authService } from '../auth/auth.service.js';
import { readOrder } from '../core/order.js';
import { instructionPartService } from '../instructionPart/instructionPart.service.js';
import { organisationService } from '../organisation/organisation.service.js';
import { projectService } from '../project/project.service.js';
import { probeFolder } from '../repoType/folderProbe.js';
import { detectRepoTypes } from '../repoType/repoType.js';
import { sessionInstructionService } from '../sessionInstruction/sessionInstruction.service.js';
import { workItemService } from '../workItem/workItem.service.js';
import { partsAtStart, partsOnRequest, sessionRules, type SessionContext } from './assemble.js';

// What a session is given to work under, and the record of it.
//
// A project that has `assemblesInstructions` set has its rules held here as
// parts, not in the repo's own files. Its sessions are given the assembled
// rules when they start and can ask for further parts by name. Which version
// of each part a session was given is recorded.
//
// The folder's type is read from this machine's disk. That holds while Mycroft
// and its sessions share a machine; a remote node will have to report it.

type Session = NonNullable<Awaited<ReturnType<typeof agentSessionService.resolveLive>>>;

let system: Actor | null = null;
async function systemActor(): Promise<Actor> {
  if (!system) system = createSystemActor((await authService.seedSystem()).user_id);
  return system;
}

/** What the session is, or null when its project does not take its rules from Mycroft. */
async function contextOf(session: Session, always = false): Promise<SessionContext | null> {
  if (!session.project_id) return null;
  const project = await projectService.findById(session.project_id);
  if (!project || (!always && !project.assemblesInstructions)) return null;
  return {
    organisation: await organisationService.nameOf(project.organisation_id),
    repoTypes: detectRepoTypes(probeFolder(session.cwd)),
    project_id: project.id,
  };
}

/**
 * The parts a session can read by name. A project whose rules still live in
 * its repo (`assemblesInstructions` off) is not given Mycroft's copies of
 * them, so it is not told them twice; playbooks exist only here, so it can
 * always read those. The worker of a piece of the core's work can also read
 * the skills its order names.
 */
async function readable(session: Session) {
  const live = await instructionPartService.findLive();
  const named = await orderedSkills(session, live);
  const context = await contextOf(session, true);
  if (!context) return named;
  const project = await projectService.findById(context.project_id ?? 0);
  const parts = partsOnRequest(live, context);
  const own = project?.assemblesInstructions
    ? parts
    : parts.filter((part) => part.kind === 'playbook');
  return [...own, ...named.filter((part) => !own.some((o) => o.id === part.id))];
}

/**
 * The skills the work order of a piece of the core's work names for its
 * worker (core/order.ts): the worker reads them by name whatever its project,
 * because Mycroft itself said to.
 */
async function orderedSkills<P extends { name: string; kind: string }>(
  session: Session,
  live: readonly P[],
): Promise<P[]> {
  if (session.thread_id === null) return [];
  const item = await workItemService.findForWorkThread(session.thread_id);
  const names = item ? (readOrder(item.order).skills ?? []) : [];
  return live.filter((part) => part.kind === 'skill' && names.includes(part.name));
}

export const instructionsService = {
  /**
   * The rules for a session of this project working in this folder, before the
   * session exists: what a harness is started with. The operator's standing
   * rule is always there, whatever the project and when there is none.
   */
  async forFolder(project_id: number | null, cwd: string): Promise<string> {
    const project = project_id === null ? null : await projectService.findById(project_id);
    if (!project?.assemblesInstructions) return sessionRules([]);
    const context = {
      organisation: await organisationService.nameOf(project.organisation_id),
      repoTypes: detectRepoTypes(probeFolder(cwd)),
      project_id: project.id,
    };
    return sessionRules(partsAtStart(await instructionPartService.findLive(), context));
  },

  /**
   * The text a session works under, recording which version of each part it
   * was given (once per part and version, however often it restarts). The
   * operator's standing rule is always there.
   */
  async atStart(session: Session): Promise<string> {
    const context = await contextOf(session);
    if (!context) return sessionRules([]);
    const parts = partsAtStart(await instructionPartService.findLive(), context);
    const actor = await systemActor();
    const had = new Set(
      (await sessionInstructionService.findForSession(session.id))
        .filter((row) => row.how === 'start')
        .map((row) => `${row.part_id}:${row.version}`),
    );
    for (const part of parts)
      if (!had.has(`${part.id}:${part.version}`))
        await sessionInstructionService.create(
          { session_id: session.id, part_id: part.id, version: part.version, how: 'start' },
          actor,
        );
    return sessionRules(parts);
  },

  /** The parts a session can read by name. Null when nothing live answers to it. */
  async list(from: string) {
    const session = await agentSessionService.resolveLive(from);
    if (!session) return null;
    return (await readable(session)).map((part) => ({
      name: part.name,
      title: part.title,
      kind: part.kind,
      layer: part.layer,
      summary: part.summary,
      version: part.version,
    }));
  },

  /** One part's text, recorded as asked for. Null when nothing live answers to the session. */
  async read(from: string, name: string): Promise<{ ok: boolean; text: string } | null> {
    const session = await agentSessionService.resolveLive(from);
    if (!session) return null;
    const part = (await readable(session)).find((candidate) => candidate.name === name);
    if (!part)
      return { ok: false, text: 'There is no part of that name for this session. See list_parts.' };
    await sessionInstructionService.create(
      { session_id: session.id, part_id: part.id, version: part.version, how: 'asked' },
      await systemActor(),
    );
    return { ok: true, text: part.body };
  },
};
