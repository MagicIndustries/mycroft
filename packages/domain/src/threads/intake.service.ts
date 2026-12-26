import { execFile } from 'node:child_process';
import { readdir, readFile, stat } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import type { Actor } from '@hodor/core';
import { webUrlOf } from '@app/shared/gitLinks.js';
import type { QuestionOption } from '@app/shared/operatorQuestion/question.js';
import type { Thread as ThreadRow } from '@app/shared/thread/thread.schemas.js';
import { alerts } from '#providers';
import { modelOptionService } from '../modelOption/modelOption.service.js';
import { operatorQuestionService } from '../operatorQuestion/operatorQuestion.service.js';
import { askClaude } from '../ownCall/ask.js';
import { forThread } from '../ownCall/context.js';
import { noteOwn } from '../orchestrator/own.js';
import { projectFolderService } from '../projectFolder/projectFolder.service.js';
import { repoService } from '../repo/repo.service.js';
import { threadService } from '../thread/thread.service.js';
import { threadWorktreeService } from '../threadWorktree/threadWorktree.service.js';
import {
  INTAKE_SCHEMA,
  INTAKE_SYSTEM,
  type IntakeAnswer,
  intakeText,
  looksLikeMany,
  planFrom,
  type StepDraft,
} from './intake.js';
import { plansService } from './plans.service.js';
import { onFirstLine } from './threads.service.js';

// Intake's fetching and laying out (rules in intake.ts). Code gathers what the
// line points at (the project's open GitHub issues, files and folders named in
// it) and the work already going on, so the one model call reads the pieces
// without fetching anything itself. Jira and kept notes come as sources later.

const run = promisify(execFile);

// PLACEHOLDERS, not measured: how much of each source the model is given.
// They keep the call to tens of thousands of tokens at most; replace them once
// real lists have been run through and their sizes are known.
const ISSUE_LIMIT = 40;
const ISSUE_BODY_CHARS = 2000;
const FILE_CHARS = 20_000;
const FOLDER_FILES = 30;
const FOLDER_FILE_CHARS = 2000;
const LAYOUT_ENTRIES = 150;

const INTAKE_MODEL = 'sonnet';
const INTAKE_TIMEOUT_MS = 4 * 60 * 1000;

/** The project's GitHub repo as owner/name, and its folder on this machine. */
async function projectRepo(projectId: number | null) {
  if (projectId === null) return { slug: null, folder: null };
  const repo = (await repoService.findAll()).find((r) => r.project_id === projectId);
  const web = webUrlOf(repo?.remoteUrl ?? null);
  const [folder] = await projectFolderService.findForProject(projectId);
  return {
    slug: web ? web.replace(/^https:\/\/github\.com\//, '') : null,
    folder: folder?.path ?? null,
  };
}

/** Open GitHub issues of the repo; only those named when the line names some. */
async function issues(slug: string, text: string): Promise<string | null> {
  try {
    const { stdout } = await run(
      'gh',
      [
        'issue',
        'list',
        '-R',
        slug,
        '--state',
        'open',
        '--limit',
        String(ISSUE_LIMIT),
        '--json',
        'number,title,body,labels,url',
      ],
      { timeout: 30_000, maxBuffer: 16 * 1024 * 1024 },
    );
    const named = new Set((text.match(/#(\d+)\b/g) ?? []).map((n) => Number(n.slice(1))));
    const list = (
      JSON.parse(stdout) as {
        number: number;
        title: string;
        body: string;
        labels: { name: string }[];
        url: string;
      }[]
    ).filter((i) => named.size === 0 || named.has(i.number));
    if (list.length === 0) return null;
    return list
      .map(
        (i) =>
          `### ${slug}#${i.number}: ${i.title}\n${i.url}${i.labels.length ? `\nLabels: ${i.labels.map((l) => l.name).join(', ')}` : ''}\n${(i.body ?? '').slice(0, ISSUE_BODY_CHARS)}`,
      )
      .join('\n\n');
  } catch {
    return null;
  }
}

/** Files and folders the line names, read. */
async function files(text: string): Promise<string[]> {
  const found: string[] = [];
  for (const raw of text.match(/(?:~\/|\/Users\/|\.\/)[^\s'"`),]+/g) ?? []) {
    const path = raw.startsWith('~/') ? join(homedir(), raw.slice(2)) : raw;
    const info = await stat(path).catch(() => null);
    if (!info) continue;
    if (info.isFile()) {
      found.push(`### ${raw}\n${(await readFile(path, 'utf8')).slice(0, FILE_CHARS)}`);
      continue;
    }
    if (!info.isDirectory()) continue;
    const names = (await readdir(path))
      .filter((n) => /\.(md|txt|markdown)$/i.test(n))
      .sort()
      .slice(0, FOLDER_FILES);
    for (const n of names)
      found.push(
        `### ${join(raw, n)}\n${(await readFile(join(path, n), 'utf8')).slice(0, FOLDER_FILE_CHARS)}`,
      );
  }
  return found;
}

/** The repo's folders, two deep, so areas can be named as real paths. */
async function layout(folder: string): Promise<string | null> {
  try {
    const { stdout } = await run('git', ['-C', folder, 'ls-tree', '-r', '--name-only', 'HEAD'], {
      timeout: 15_000,
      maxBuffer: 64 * 1024 * 1024,
    });
    const dirs = new Set<string>();
    for (const f of stdout.split('\n')) {
      const parts = f.split('/');
      if (parts.length > 1) dirs.add(parts.slice(0, Math.min(2, parts.length - 1)).join('/'));
    }
    return [...dirs].sort().slice(0, LAYOUT_ENTRIES).join('\n');
  } catch {
    return null;
  }
}

/** Work going on now: threads with branches not yet on their default branch. */
async function goingOn(): Promise<string | null> {
  const lines: string[] = [];
  for (const w of await threadWorktreeService.findUnlanded()) {
    const t = await threadService.findById(w.thread_id);
    if (t && !t.closedAt) lines.push(`- "${t.title}" on ${w.branch}`);
  }
  return lines.length > 0 ? lines.join('\n') : null;
}

function questionFor(planId: number, step: StepDraft): { text: string; options: QuestionOption[] } {
  const release = { do: 'release_step' as const, plan: planId, step: step.key };
  const leave = {
    label: 'Leave it out',
    action: { do: 'cancel_step' as const, plan: planId, step: step.key },
  };
  if (step.state === 'held' && step.question)
    return {
      text: `"${step.title}", from your list: ${step.question.text}`,
      options: [
        ...step.question.options.slice(0, 6).map((o) => ({
          label: o.label.slice(0, 200),
          ...(o.detail ? { detail: o.detail.slice(0, 2000) } : {}),
          action: release,
        })),
        leave,
      ],
    };
  return {
    text: `"${step.title}", from your list, is set aside: ${step.why ?? 'it needs you before it starts.'}`,
    options: [
      {
        label: 'Think it through with me',
        detail: 'A thread of its own, to work out the design with you before anything is built.',
        action: {
          do: 'start_thread',
          title: `Design: ${step.title}`.slice(0, 80),
          ask: `Work out with the operator how to approach this piece of a list, before anything is built. Ask what you need to; propose the approach and the steps.\n\n${step.ask}`,
          relation: 'aside',
          purpose: 'plan',
        },
      },
      { label: 'Do it anyway', action: release },
      leave,
    ],
  };
}

export const intakeService = {
  /**
   * Read the first line of an operator's thread for a list of separate pieces
   * of work. When it is one, lay them out as a plan Mycroft runs and return
   * what the operator is told; null when it is one piece of work (or the call
   * failed), so the thread starts as usual.
   */
  async take(thread: ThreadRow, text: string, actor: Actor): Promise<string | null> {
    if (!looksLikeMany(text)) return null;
    const { slug, folder } = await projectRepo(thread.project_id);
    const [fromIssues, fromFiles, tree, others] = await Promise.all([
      slug && /\b(tickets?|issues?|bugs?|#\d+)\b/i.test(text) ? issues(slug, text) : null,
      files(text),
      folder ? layout(folder) : null,
      goingOn(),
    ]);
    const prompt = [
      `The operator's line:\n${text}`,
      slug ? `The project's repo: ${slug}${folder ? ` (on this machine at ${folder})` : ''}.` : '',
      fromIssues ? `Its open GitHub issues:\n${fromIssues}` : '',
      fromFiles.length > 0 ? `Files the line names:\n${fromFiles.join('\n\n')}` : '',
      tree ? `The repo's folders:\n${tree}` : '',
      others ? `Work already going on, each on its own branch:\n${others}` : '',
    ]
      .filter(Boolean)
      .join('\n\n');
    const asked = await forThread(thread.id, () =>
      askClaude({
        job: 'intake',
        model: INTAKE_MODEL,
        system: INTAKE_SYSTEM,
        prompt,
        schema: INTAKE_SCHEMA,
        timeoutMs: INTAKE_TIMEOUT_MS,
      }),
    );
    if (!asked.ok) {
      void noteOwn({
        kind: 'plan',
        thread_id: thread.id,
        summary: `Could not read the line for a list, so it starts as one piece of work: ${asked.out.slice(0, 300)}`,
        failed: true,
      });
      return null;
    }
    const answer = asked.answer as IntakeAnswer | undefined;
    if (!answer?.many || answer.items.length < 2) return null;
    const steps = planFrom(answer);
    // A model the line names ("use haiku") runs every piece, when Mycroft has it enabled.
    const named = text.match(/\b(haiku|sonnet|opus)\b/i)?.[1]?.toLowerCase() ?? null;
    const model = named && (await modelOptionService.findByName(named))?.enabled ? named : null;
    const { plan, held } = await plansService.fromIntake(
      thread,
      answer.summary,
      steps,
      actor,
      model,
    );
    for (const step of steps.filter((s) => s.state === 'held' || s.state === 'set_aside')) {
      const q = questionFor(plan.id, step);
      await operatorQuestionService.create(
        {
          session_id: null,
          thread_id: thread.id,
          question: q.text,
          options: q.options,
          recommended: null,
          blocking: false,
          status: 'open',
          answer: null,
          answeredAt: null,
          outcome: null,
        },
        actor,
      );
    }
    const asks = steps.filter((s) => s.state === 'held' || s.state === 'set_aside').length;
    if (asks > 0)
      await alerts
        .send({
          kind: 'question',
          title: `"${thread.title}" needs you`,
          body: `${asks} piece${asks === 1 ? '' : 's'} of your list wait for your answer; the rest have started.`,
        })
        .catch(() => undefined);
    await threadService.announce(thread.id);
    return [
      intakeText(answer, steps),
      held ? `Some pieces wait for room before they start: ${held}` : '',
    ]
      .filter(Boolean)
      .join('\n');
  },
};

onFirstLine((thread, text, actor) => intakeService.take(thread, text, actor));
