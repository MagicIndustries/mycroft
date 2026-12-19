import { describe, expect, it } from 'vitest';
import { AGENT_PURPOSE } from './agentSession.constants.js';
import { THREAD_PURPOSE } from '../thread/thread.constants.js';
import { THREAD_NUDGE_PURPOSE } from '../threadNudge/threadNudge.constants.js';
import {
  helperPurpose,
  originWords,
  PURPOSE_MARK,
  readPurpose,
  startedByWords,
  repoRule,
} from './purpose.js';

describe('purposes', () => {
  it('reads a purpose however it was typed, and nothing else', () => {
    expect(readPurpose(' Research ')).toBe('research');
    expect(readPurpose('arbitrate')).toBe('arbitrate');
    // The name of the agent that does the work reads as the work.
    expect(readPurpose('adversary')).toBe('challenge');
    expect(readPurpose('coder')).toBe('build');
    expect(readPurpose('devops')).toBe('operate');
    expect(readPurpose('Expert reviewer')).toBe('review');
    // A judge is the router's chooser of models, not a purpose.
    expect(readPurpose('judge')).toBeNull();
    expect(readPurpose('none')).toBeNull();
    expect(readPurpose('coding')).toBeNull();
    expect(readPurpose(undefined)).toBeNull();
  });

  it('keeps one list of purposes for agents, threads and suggested threads', () => {
    expect(THREAD_PURPOSE).toEqual(AGENT_PURPOSE);
    expect(THREAD_NUDGE_PURPOSE).toEqual(AGENT_PURPOSE);
  });

  it('gives every purpose a mark of its own', () => {
    const marks = AGENT_PURPOSE.map((p) => PURPOSE_MARK[p]);
    expect(new Set(marks).size).toBe(AGENT_PURPOSE.length);
  });

  it('takes a helper’s purpose from its kind only when the kind says it', () => {
    expect(helperPurpose('Explore')).toBe('research');
    expect(helperPurpose('Plan')).toBe('plan');
    expect(helperPurpose('general-purpose')).toBeNull();
    expect(helperPurpose(null)).toBeNull();
  });

  it('says what started a session, naming the session it sits under', () => {
    expect(startedByWords('operator', null)).toBe('started by you');
    expect(startedByWords('mycroft', null)).toBe('started by Mycroft');
    expect(startedByWords('session', 't4-core')).toBe('asked for by t4-core');
    expect(startedByWords('session', null)).toBe('asked for by another session');
    expect(startedByWords(null, null)).toBeNull();
  });

  it('says where a thread came from', () => {
    expect(originWords('typed', null)).toBe('a thought of yours');
    expect(originWords('agent', 't4-core')).toBe('split out by t4-core');
    expect(originWords(null, null)).toBeNull();
  });

  it('tells an agent whose result is a report to leave repos alone, and no other', () => {
    expect(repoRule('research')).toContain('do not change, commit to or push any repo');
    expect(repoRule('research')).toContain('finding something out');
    for (const p of ['plan', 'review', 'challenge', 'arbitrate', 'analyze'] as const)
      expect(repoRule(p)).not.toBeNull();
    for (const p of ['build', 'test', 'introspect', 'operate', 'coordinate'] as const)
      expect(repoRule(p)).toBeNull();
    expect(repoRule(null)).toBeNull();
  });
});
