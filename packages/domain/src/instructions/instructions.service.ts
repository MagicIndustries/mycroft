import { createSystemActor, type Actor } from '@hodor/core';
import { agentSessionService } from '../agentSession/agentSession.service.js';
import { authService } from '../auth/auth.service.js';
import { instructionPartService } from '../instructionPart/instructionPart.service.js';
import { organisationService } from '../organisation/organisation.service.js';
import { projectService } from '../project/project.service.js';
import { probeFolder } from '../repoType/folderProbe.js';
import { detectRepoTypes } from '../repoType/repoType.js';
import { sessionInstructionService } from '../sessionInstruction/sessionInstruction.service.js';
import { partsAtStart, partsOnRequest, startText, type SessionContext } from './assemble.js';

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
 * always read those.
 */
async function readable(session: Session) {
  const context = await contextOf(session, true);
  if (!context) return [];
  const project = await projectService.findById(context.project_id ?? 0);
  const parts = partsOnRequest(await instructionPartService.findLive(), context);
  return project?.assemblesInstructions ? parts : parts.filter((part) => part.kind === 'playbook');
}

export const instructionsService = {
  /**
   * The rules for a session of this project working in this folder, before the
   * session exists: what a harness is started with. Empty when there are none.
   */
  async forFolder(project_id: number, cwd: string): Promise<string> {
    const project = await projectService.findById(project_id);
    if (!project?.assemblesInstructions) return '';
    const context = {
      organisation: await organisationService.nameOf(project.organisation_id),
      repoTypes: detectRepoTypes(probeFolder(cwd)),
      project_id: project.id,
    };
    return startText(partsAtStart(await instructionPartService.findLive(), context));
  },

  /**
   * The text a session works under, recording which version of each part it
   * was given (once per part and version, however often it restarts). Empty
   * when there is none.
   */
  async atStart(session: Session): Promise<string> {
    const context = await contextOf(session);
    if (!context) return '';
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
    return startText(parts);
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
