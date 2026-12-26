import { createSystemActor, type Actor } from '@hodor/core';
import type {
  ApprovalDecide,
  Board,
  SessionPark,
} from '@app/shared/agentSession/agentSession.schemas.js';
import { agentSessionService } from '../agentSession/agentSession.service.js';
import { approvalService } from '../approval/approval.service.js';
import { authService } from '../auth/auth.service.js';
import { quotaService } from '../quota/quota.service.js';
import { claudeCode } from '../bridge/claudeCode.js';
import { harnessService } from '../harness/harness.service.js';
import { parkedItemService } from '../parkedItem/parkedItem.service.js';
import { projectService } from '../project/project.service.js';
import { deploymentsService } from '../deploy/deployments.service.js';
import { deployTargetService } from '../deployTarget/deployTarget.service.js';
import { partProposalService } from '../partProposal/partProposal.service.js';
import { workRequestService } from '../workRequest/workRequest.service.js';
import { secretAccessService } from '../secretAccess/secretAccess.service.js';
import { sessionReadService } from '../sessionRead/sessionRead.service.js';
import { settingService } from '../setting/setting.service.js';
import { dayStart, readOperatorSettings } from '@app/shared/setting/operatorSettings.js';
import { buildNeeds } from './needs.js';

// What the operator's console shows beyond the records themselves: the board
// in its fixed order, and the one queue of things that need a person.
//
// The queue's rule, in full: a session is in it only when it is waiting on the
// operator (blocked on a permission, asked a question, or failed), and a
// parked note is in it only once its trigger has happened. It is ordered by
// class, then by how long each has waited. Nothing else puts anything in it.

// A native session's turn runs inside this process, so a turn that was under
// way when the server last stopped is gone. Once per process, any native
// session still marked working with nothing running it is set idle and flagged
// as failed, so it shows up in the queue and is not left looking busy for ever.
let recovered = false;
async function recoverNative(): Promise<void> {
  if (recovered) return;
  recovered = true;
  const system = createSystemActor((await authService.seedSystem()).user_id);
  for (const session of await agentSessionService.findLive()) {
    if (session.kind !== 'native' || session.state !== 'working') continue;
    if (harnessService.isRunning(session.id)) continue;
    await agentSessionService.update(
      session.id,
      {
        state: 'idle',
        needs: 'failure',
        needsNote:
          'Its turn was cut off when the Mycroft server restarted. Send it a message to carry on.',
      },
      system,
    );
  }
}

export const consoleService = {
  async board(actor: Actor): Promise<Board> {
    await recoverNative();
    const [
      sessions,
      reads,
      parked,
      stored,
      pending,
      access,
      held,
      proposed,
      deploys,
      targets,
      projects,
    ] = await Promise.all([
      agentSessionService.findBoard(),
      sessionReadService.findForUser(actor.id),
      parkedItemService.findOpen(),
      settingService.forUser(actor.id),
      approvalService.findPending(),
      secretAccessService.pending(),
      workRequestService.findHeld(),
      partProposalService.findHeld(),
      deploymentsService.pending(),
      deployTargetService.findAll(),
      projectService.findAll(),
    ]);
    const projectName = new Map(projects.map((p) => [p.id, p.name]));
    const work = held.flatMap((request) =>
      request.fromSession_id === null
        ? []
        : [
            {
              id: request.id,
              session_id: request.fromSession_id,
              project: projectName.get(request.toProject_id) ?? 'a project',
              title: request.title,
              createdAt: request.createdAt,
            },
          ],
    );
    // Only an approval whose session is still waiting here can be answered here.
    const approvals = new Map(
      pending.filter((a) => approvalService.isHeld(a.id)).map((a) => [a.session_id, a.id]),
    );
    const seen = new Map(reads.map((r) => [r.session_id, r.seenAt]));

    const needs = buildNeeds(
      sessions,
      parked,
      dayStart(new Date(), readOperatorSettings(stored)),
      approvals,
      access,
      work,
      proposed.flatMap((proposal) =>
        proposal.fromSession_id === null
          ? []
          : [
              {
                id: proposal.id,
                session_id: proposal.fromSession_id,
                name: proposal.name,
                note: proposal.note,
                createdAt: proposal.createdAt,
              },
            ],
      ),
      deploys.flatMap((deployment) =>
        deployment.fromSession_id === null
          ? []
          : [
              {
                id: deployment.id,
                session_id: deployment.fromSession_id,
                target: targets.find((t) => t.id === deployment.target_id)?.name ?? 'a target',
                ref: deployment.ref,
                reason: deployment.reason,
                createdAt: deployment.createdAt,
              },
            ],
      ),
    );
    return {
      sessions: sessions.map((s) => ({ ...s, seenAt: seen.get(s.id) ?? null })),
      needs,
    };
  },

  /** This person is looking at the session now. Null when there is no such session. */
  async seen(sessionId: number, actor: Actor): Promise<{ previous: Date | null } | null> {
    if (!(await agentSessionService.findById(sessionId))) return null;
    return { previous: await sessionReadService.mark(sessionId, actor) };
  },

  async park(sessionId: number, input: SessionPark, actor: Actor) {
    if (!(await agentSessionService.findById(sessionId))) return null;
    const item = await parkedItemService.create(
      {
        session_id: sessionId,
        note: input.note,
        trigger: input.trigger,
        status: 'waiting',
        dueAt: null,
      },
      actor,
    );
    await agentSessionService.announce(sessionId);
    return item;
  },

  async parkedDone(id: number, actor: Actor) {
    const item = await parkedItemService.update(id, { status: 'done' }, actor);
    if (item) await agentSessionService.announce(item.session_id);
    return item;
  },

  /** Answer what a session asked permission to do. Null when there is no such approval. */
  async decide(id: number, input: ApprovalDecide, actor: Actor) {
    const result = await approvalService.decide(
      id,
      { decision: input.decision, message: input.message ?? null },
      actor,
    );
    if (!result || 'error' in result) return result;
    await agentSessionService.update(
      result.session_id,
      { needs: 'nothing', needsNote: null, state: 'working' },
      actor,
    );
    return { id: result.id, status: result.status };
  },

  /** End a session: stop its process where there is one, and mark it ended. */
  async end(sessionId: number, actor: Actor) {
    const session = await agentSessionService.findById(sessionId);
    if (!session) return null;
    if (session.kind === 'claude_code' && session.state !== 'ended')
      await claudeCode.stop(session.externalId, await quotaService.folderOf(session));
    return agentSessionService.update(
      sessionId,
      { state: 'ended', needs: 'nothing', needsNote: null },
      actor,
    );
  },

  /** Take an ended session off the board. Its record and history stay. */
  async archive(sessionId: number, actor: Actor) {
    const session = await agentSessionService.findById(sessionId);
    if (!session) return null;
    if (session.state !== 'ended') return { error: 'End the session before archiving it.' };
    return agentSessionService.update(sessionId, { archived: true }, actor);
  },
};
