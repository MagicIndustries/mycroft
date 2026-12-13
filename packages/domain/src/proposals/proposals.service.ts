import { createSystemActor, type Actor } from '@hodor/core';
import { alerts } from '#providers';
import { agentSessionService } from '../agentSession/agentSession.service.js';
import { authService } from '../auth/auth.service.js';
import { bridgeService } from '../bridge/bridge.service.js';
import { instructionPartService } from '../instructionPart/instructionPart.service.js';
import { partProposalService } from '../partProposal/partProposal.service.js';
import type { PartProposalKind } from '@app/shared/partProposal/partProposal.constants.js';

// Changes to instruction parts that a session proposes.
//
// A session reads rules, skills and playbooks; it never writes them. When it
// finds one wrong or missing it proposes the new text here. The proposal is
// held for the operator, who reads the old and new text side by side and says
// yes or no. A yes makes the next version of the part (or the part itself, if
// it is new); the session that proposed it is told either way.
//
// The operator's own edits in the console are not proposals: they take effect
// when saved.

export type ProposalAnswer = { ok: boolean; text: string };

let system: Actor | null = null;
async function systemActor(): Promise<Actor> {
  if (!system) system = createSystemActor((await authService.seedSystem()).user_id);
  return system;
}

export const proposalsService = {
  /** A session proposes a new part or a new text for one. Null when nothing live answers to it. */
  async propose(input: {
    from: string;
    name: string;
    body: string;
    note: string;
    title?: string | undefined;
    summary?: string | undefined;
    kind?: PartProposalKind | undefined;
  }): Promise<ProposalAnswer | null> {
    const session = await agentSessionService.resolveLive(input.from);
    if (!session) return null;
    const name = input.name.trim();
    const part = (await instructionPartService.findLive()).find((p) => p.name === name);
    if (part && part.body.trim() === input.body.trim())
      return { ok: false, text: 'That is the text the part already has.' };
    if (!part && (!input.title || !input.kind))
      return {
        ok: false,
        text: 'There is no part of that name, so this would be a new one: give it a title and a kind (playbook, skill, rule, notes, reference or agent).',
      };
    const waiting = (await partProposalService.findHeld()).find(
      (held) => held.name === name && held.fromSession_id === session.id,
    );
    if (waiting)
      return {
        ok: false,
        text: `Your proposal #${waiting.id} for ${name} is still waiting for the operator. Wait for the answer before proposing again.`,
      };
    const proposal = await partProposalService.create(
      {
        part_id: part?.id ?? null,
        name,
        title: input.title?.trim() || part?.title || name,
        kind: (input.kind ?? part?.kind ?? 'playbook') as PartProposalKind,
        project_id: part ? null : (session.project_id ?? null),
        summary: input.summary?.trim() || part?.summary || null,
        body: input.body,
        note: input.note,
        fromSession_id: session.id,
        state: 'held',
        answer: null,
        decidedAt: null,
      },
      await systemActor(),
    );
    await alerts.send({
      kind: 'proposal',
      title: `${session.title} proposes ${part ? 'a change to' : 'a new part,'} ${name}`,
      body: input.note,
    });
    await agentSessionService.announce(session.id);
    return {
      ok: true,
      text: `Proposal #${proposal.id} is recorded and waits for the operator. Nothing has changed yet: keep working from the text in force. You will get a message with the answer.`,
    };
  },

  /** Proposals that wait for the operator. */
  pending: () => partProposalService.findHeld(),

  /** The operator's answer. A yes writes the part; the session that proposed it is told. */
  async decide(
    id: number,
    input: { decision: 'allow' | 'deny'; message?: string | null | undefined },
    actor: Actor,
  ) {
    const proposal = await partProposalService.findById(id);
    if (!proposal) return undefined;
    if (proposal.state !== 'held') return { error: 'That proposal has already been decided.' };
    const session = proposal.fromSession_id
      ? await agentSessionService.findById(proposal.fromSession_id)
      : undefined;
    const by = session ? `Proposed by the session ${session.title}` : 'Proposed by a session';
    let outcome = 'was declined';
    if (input.decision === 'allow') {
      const note = `${by}: ${proposal.note}`;
      const written = proposal.part_id
        ? await instructionPartService.revise(
            proposal.part_id,
            { body: proposal.body, summary: proposal.summary, note },
            actor,
          )
        : await instructionPartService.add(
            {
              name: proposal.name,
              title: proposal.title,
              kind: proposal.kind,
              // A new part starts with the project it was written for. The
              // operator widens it from the part's own screen.
              layer: proposal.project_id ? 'project' : 'instance',
              scope: null,
              project_id: proposal.project_id,
              service_id: null,
              environment_id: null,
              summary: proposal.summary,
              body: proposal.body,
              source: by,
            },
            actor,
          );
      if (!written) return { error: 'The part it would change no longer exists.' };
      if ('error' in written) return { error: written.error };
      outcome = proposal.part_id
        ? `was accepted: ${proposal.name} is now at version ${written.version}`
        : `was accepted: ${proposal.name} now exists`;
    }
    const state = input.decision === 'allow' ? 'accepted' : 'declined';
    await partProposalService.update(
      id,
      { state, answer: input.message ?? null, decidedAt: new Date() },
      actor,
    );
    if (proposal.fromSession_id)
      await bridgeService.sendFromOperator(
        proposal.fromSession_id,
        `Your proposal #${id} for ${proposal.name} ${outcome}.${input.message ? `\n\n${input.message}` : ''}`,
        actor,
      );
    return { id, status: state as string };
  },
};
