import { describe, expect, it } from 'vitest';
import { codeBlock } from '../risk/risk.service.js';
import { run } from './ask.js';

describe('running a model call', () => {
  it('gives up at the timeout even when the command has started children', async () => {
    const started = Date.now();
    await expect(
      run('sh', ['-c', 'sleep 30 & sleep 30'], { cwd: '/tmp', timeout: 300, maxBuffer: 1024 }),
    ).rejects.toThrow(/Timed out/);
    expect(Date.now() - started).toBeLessThan(2_000);
  });

  it('does not wait for input', async () => {
    const out = await run('sh', ['-c', 'cat; echo done'], {
      cwd: '/tmp',
      timeout: 2_000,
      maxBuffer: 1024,
    });
    expect(out.stdout.trim()).toBe('done');
  });
});

describe('a command shown in markdown', () => {
  it('is fenced so nothing in it is read as markdown', () => {
    expect(codeBlock('T=$CLAUDE_JOB_DIR; grep "[^A-Z_]"')).toBe(
      '~~~\nT=$CLAUDE_JOB_DIR; grep "[^A-Z_]"\n~~~',
    );
    expect(codeBlock('echo ~~~~')).toBe('~~~~~\necho ~~~~\n~~~~~');
  });
});
