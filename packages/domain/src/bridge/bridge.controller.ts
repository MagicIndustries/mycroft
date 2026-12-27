import type { BridgeQuestionAsk } from '@app/shared/operatorQuestion/question.js';
import { questionsService } from '../questions/questions.service.js';
import { connectionsService } from '../connections/connections.service.js';
import { agentSessionService } from '../agentSession/agentSession.service.js';
import { nodeService } from '../node/node.service.js';
import type {
  BridgeConflictAsk,
  BridgeConflictReport,
  BridgeDecision,
  BridgeDeployAsk,
  BridgePartPropose,
  BridgeWorkAsk,
  BridgeWorkFinish,
} from '@app/shared/bridge/bridge.schemas.js';
import { deploymentsService } from '../deploy/deployments.service.js';
import { decisionsService } from '../decisions/decisions.service.js';
import { proposalsService } from '../proposals/proposals.service.js';
import { workRequestsService } from '../workRequests/workRequests.service.js';
import { instructionsService } from '../instructions/instructions.service.js';
import type {
  BridgeAccessAsk,
  BridgeAccessRun,
  BridgeSplitPropose,
  BridgePlanPropose,
  BridgePlanAmend,
  BridgeHookBody,
  BridgeNote,
  BridgeReport,
  BridgeSend,
} from '@app/shared/bridge/bridge.schemas.js';
import { secretAccessService } from '../secretAccess/secretAccess.service.js';
import { conflictsService } from '../threads/conflicts.service.js';
import { threadNudgesService } from '../threads/threadNudges.service.js';
import { plansService } from '../threads/plans.service.js';
import { packetsService } from '../threads/packets.service.js';
import type { PacketRead, PacketReport } from '@app/shared/resultPacket/resultPacket.schemas.js';
import { threadReposService } from '../threads/threadRepos.service.js';
import { bridgeService as service } from './bridge.service.js';

export const bridgeController = {
  hook: (event: string, body: BridgeHookBody, gone?: Promise<void>) =>
    service.hook(event, body, gone),
  send: (input: BridgeSend) => service.send(input),
  report: (input: BridgeReport) => service.report(input),
  packet: (input: PacketReport) => packetsService.report(input),
  packetsRead: (input: PacketRead) => packetsService.read(input),
  note: (input: BridgeNote) => service.note(input),
  hello: (sessionId: string) => service.hello(sessionId),
  sessions: () => service.sessions(),
  partPropose: (input: BridgePartPropose) => proposalsService.propose(input),
  deployTargets: (from: string) => deploymentsService.targets(from),
  deployAsk: (input: BridgeDeployAsk) => deploymentsService.ask(input),
  deployStatus: (from: string, id: number) => deploymentsService.status(from, id),
  decisionRecord: (input: BridgeDecision) => decisionsService.record(input),
  decisionList: (from: string) => decisionsService.list(from),
  conflictReport: (input: BridgeConflictReport) => conflictsService.report(input),
  conflictAsk: (input: BridgeConflictAsk) => conflictsService.ask(input),
  questionAsk: (input: BridgeQuestionAsk) => questionsService.ask(input),
  workProjects: (from: string) => workRequestsService.projects(from),
  workAsk: (input: BridgeWorkAsk) => workRequestsService.ask(input),
  workFinish: (input: BridgeWorkFinish) => workRequestsService.finish(input),
  /** What the session's folder needs to be runnable, and what this machine lacks for it. */
  async repoSetup(from: string) {
    const session = await agentSessionService.resolveLive(from);
    if (!session) return null;
    return { ok: true, text: await nodeService.setupFor(session.cwd) };
  },
  connections: (from: string) => connectionsService.list(from),
  reposList: (from: string) => threadReposService.list(from),
  reposBring: (from: string, name: string) => threadReposService.bring(from, name),
  splitPropose: (input: BridgeSplitPropose) => threadNudgesService.propose(input),
  planPropose: (input: BridgePlanPropose) => plansService.propose(input),
  planAmend: (input: BridgePlanAmend) => plansService.amend(input),
  partsList: (from: string) => instructionsService.list(from),
  partRead: (from: string, name: string) => instructionsService.read(from, name),
  accessList: (from: string) => secretAccessService.list(from),
  accessAsk: (input: BridgeAccessAsk) => secretAccessService.ask(input),
  accessRun: (input: BridgeAccessRun) => secretAccessService.run(input),
};
