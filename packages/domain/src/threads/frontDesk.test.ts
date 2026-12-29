import { describe, expect, it } from 'vitest';
import { deskPrompt, readDesk } from './frontDesk.js';

describe("Mycroft's read of a line typed while the session is busy", () => {
  it('takes a usable call and refuses anything else, so the line is simply passed on', () => {
    expect(readDesk({ route: 'pass', reply: 'Passing that on.' })).toEqual({
      route: 'pass',
      reply: 'Passing that on.',
      title: null,
    });
    expect(
      readDesk({ route: 'parallel', reply: 'Starting it apart.', title: 'Fix login' }),
    ).toEqual({ route: 'parallel', reply: 'Starting it apart.', title: 'Fix login' });
    expect(readDesk({ route: 'parallel', reply: 'No title' })).toBeNull();
    expect(readDesk({ route: 'shout', reply: 'x' })).toBeNull();
    expect(readDesk({ route: 'answer', reply: '  ' })).toBeNull();
    expect(readDesk(null)).toBeNull();
  });

  it('gives the model the line, what the session is doing, the records and his answers', () => {
    const prompt = deskPrompt({
      line: 'where would I find the android app id?',
      thread: 'Release pipeline',
      doing: 'Bash npx jest',
      task: 'Add the ops command',
      standing: 'Now: its session is working.',
      decisions: [{ question: 'Which Android app id?', answer: 'com.emagineer.app' }],
    });
    expect(prompt).toContain('<session_is_running_now>Bash npx jest</session_is_running_now>');
    expect(prompt).toContain('1. Which Android app id? → com.emagineer.app');
    expect(prompt).toContain('where would I find the android app id?');
  });
});
