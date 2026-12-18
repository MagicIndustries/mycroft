import type { Actor } from '@hodor/core';
import { agentSessionService } from '../agentSession/agentSession.service.js';
import { handoverService } from '../handover/handover.service.js';
import { sessionEventService } from '../sessionEvent/sessionEvent.service.js';
import { complete, type ChatMessage } from './chat.js';
import { runTool, TOOLS, type Bus } from './tools.js';

// Mycroft's own agent loop, for models that are not Claude Code: give the
// model the conversation and the tools, run the tools it asks for, repeat
// until it answers in words. It runs in this process for now and moves to the
// per-machine node daemon with the rest of session control.
//
// The event log is the conversation. Every message in and out is a
// `harness.message` event, so a turn can be continued by any process that can
// read the log, and everything the model did is there to study afterwards.

type Session = NonNullable<Awaited<ReturnType<typeof agentSessionService.findById>>>;

export interface HarnessRun {
  session: Session;
  /** What to say to the model to begin this turn. */
  prompt: string;
  endpoint: string;
  model: string;
  /** Project name and task, for the model's instructions. */
  project?: string;
  /** The rules Mycroft holds for this session's project, assembled; empty when there are none. */
  rules?: string;
  bus: Bus;
  /** Mail that arrived for the session while it worked; null when there is none. */
  takeMail(): Promise<string | null>;
  actor: Actor;
}

// PLACEHOLDER, not measured: the most model calls one turn may make before the
// harness stops it, so a model going round in circles cannot run for ever.
// Replace it from the step counts of real turns in the event log.
const MAX_STEPS = 40;

const running = new Set<number>();

const instructions = (run: HarnessRun) =>
  [
    'You are a coding agent run by Mycroft, an agent orchestration platform.',
    `Your name on the Mycroft bus is "${run.session.title}".`,
    run.project ? `You are working on the project "${run.project}".` : '',
    run.session.task ? `Your task: ${run.session.task}` : '',
    `Your working folder is ${run.session.cwd}. File paths you give to tools are relative to it, and you cannot reach outside it.`,
    'You can list folders, read files and write files. You cannot run commands or tests: if the work needs that, say so in your answer instead of guessing at the result.',
    'Look at the files before you answer a question about them. When you are done, answer in plain words: what you did or found, and anything left undone.',
    run.rules ? `\n${run.rules}` : '',
  ]
    .filter(Boolean)
    .join('\n');

/** What the model said, without any reasoning it wrapped in think tags. */
const spoken = (content: string | null) =>
  (content ?? '').replace(/<think>[\s\S]*?<\/think>/g, '').trim();

async function history(run: HarnessRun): Promise<ChatMessage[]> {
  const events = await sessionEventService.findOfTypeForSession(run.session.id, 'harness.message');
  const past = events.map((e) => (e.payload as { message: ChatMessage }).message);
  return [{ role: 'system', content: instructions(run) }, ...past];
}

export const harnessService = {
  isRunning: (sessionId: number) => running.has(sessionId),

  /**
   * Run one turn of a native session, to its end. Never throws: a failure is
   * recorded in the session's log and left as its last message.
   */
  async run(run: HarnessRun): Promise<void> {
    const { session, actor } = run;
    if (running.has(session.id)) return;
    running.add(session.id);
    const log = (type: string, payload: Record<string, unknown>) =>
      sessionEventService.create({ session_id: session.id, type, payload }, actor);
    const say = async (message: ChatMessage) => {
      messages.push(message);
      await log('harness.message', { message });
    };
    let messages: ChatMessage[] = [];
    let last = '';
    let failed = false;
    // Carried on from the session's earlier turns.
    const used = {
      input: session.tokensInput,
      output: session.tokensOutput,
      calls: session.modelCalls,
    };
    try {
      await agentSessionService.update(
        session.id,
        { state: 'working', needs: 'nothing', needsNote: null, lastSeenAt: new Date() },
        actor,
      );
      messages = await history(run);
      await log('harness.prompt', { prompt: run.prompt });
      await say({ role: 'user', content: run.prompt });

      let steps = 0;
      for (;;) {
        if (steps++ >= MAX_STEPS) {
          failed = true;
          last = `Stopped after ${MAX_STEPS} steps without finishing.`;
          await log('harness.error', { error: last });
          break;
        }
        const answer = await complete({
          endpoint: run.endpoint,
          model: run.model,
          messages,
          tools: TOOLS,
        });
        await log('harness.completion', {
          model: run.model,
          step: steps,
          durationMs: answer.durationMs,
          finishReason: answer.finishReason,
          ...answer.usage,
        });
        // What the model's server says each call used, kept as a running count.
        used.input += answer.usage.promptTokens ?? 0;
        used.output += answer.usage.completionTokens ?? 0;
        used.calls += 1;
        await agentSessionService
          .update(
            session.id,
            { tokensInput: used.input, tokensOutput: used.output, modelCalls: used.calls },
            actor,
          )
          .catch(() => undefined);
        await say(answer.message);

        const calls = answer.message.tool_calls ?? [];
        if (calls.length > 0) {
          for (const call of calls) {
            const started = Date.now();
            const result = await runTool(call.function.name, call.function.arguments, {
              root: session.cwd,
              bus: run.bus,
            });
            await log('harness.tool', {
              name: call.function.name,
              arguments: call.function.arguments,
              durationMs: Date.now() - started,
              failed: result.startsWith('Failed:'),
            });
            await say({ role: 'tool', tool_call_id: call.id, content: result });
          }
          continue;
        }

        last = spoken(answer.message.content);
        // The turn is over unless mail came in while it worked.
        const mail = await run.takeMail();
        if (!mail) break;
        await log('harness.reply', { last_assistant_message: last });
        await say({ role: 'user', content: mail });
      }
      await log('harness.reply', { last_assistant_message: last });
    } catch (error) {
      failed = true;
      last = `The turn failed: ${error instanceof Error ? error.message : String(error)}`;
      await log('harness.error', { error: last }).catch(() => undefined);
    } finally {
      running.delete(session.id);
      // A session ended by the operator while it worked stays ended.
      const ended = (await agentSessionService.findById(session.id))?.state === 'ended';
      await agentSessionService
        .update(
          session.id,
          {
            ...(ended ? {} : { state: 'idle' as const }),
            lastMessage: last,
            lastSeenAt: new Date(),
          },
          actor,
        )
        .catch(() => undefined);
      if (!ended)
        await handoverService
          .turnEnded(session.id, { reply: last, failed }, actor)
          .catch(() => undefined);
    }
  },
};
