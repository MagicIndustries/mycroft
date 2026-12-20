import { describe, expect, it } from 'vitest';
import { assessmentLines, keepAwakeTool } from './machine.js';

describe('keepAwakeTool', () => {
  it('knows the tool for a Mac and for Linux, and says when it knows none', () => {
    expect(keepAwakeTool('darwin')?.tool).toBe('caffeinate');
    expect(keepAwakeTool('linux')?.tool).toBe('systemd-inhibit');
    expect(keepAwakeTool('win32')).toBeNull();
  });
});

describe('assessmentLines', () => {
  it('says what the machine is, what is recommended and what is missing', () => {
    const lines = assessmentLines({
      name: 'styx',
      use: 'dedicated',
      platform: 'linux-x64',
      reading: { cores: 8, loadPercent: 20, memoryTotalMb: 32768, memoryAvailableMb: null },
      keepAwake: { tool: 'systemd-inhibit', comes: 'part of systemd', present: false },
      recommendations: [
        { name: 'Load', kind: 'node_load_percent', amount: 85, reason: 'A starting figure.' },
      ],
      toDo: ['Install systemd-inhibit.'],
    }).join('\n');
    expect(lines).toContain('styx (linux-x64), a dedicated node');
    expect(lines).toContain('8 cores, at 20% load now');
    expect(lines).toContain('32 GB memory, free not known');
    expect(lines).toContain('systemd-inhibit (part of systemd), MISSING');
    expect(lines).toContain('node_load_percent = 85');
    expect(lines).toContain('- Install systemd-inhibit.');
  });
});
