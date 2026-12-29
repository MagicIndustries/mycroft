import { describe, expect, it } from 'vitest';
import { voiceOf } from './transcriptVoice.js';

describe('who a line in a thread is for', () => {
  it("is the operator's own for what they typed", () => {
    expect(voiceOf('prompt')).toBe('you');
    expect(voiceOf('note')).toBe('you');
    expect(voiceOf('later')).toBe('you');
  });
  it('speaks to the operator when a session replies or reports', () => {
    expect(voiceOf('reply')).toBe('speaks');
    expect(voiceOf('report')).toBe('speaks');
  });
  it('is background for housekeeping and for messages between sessions', () => {
    expect(voiceOf('lifecycle')).toBe('background');
    expect(voiceOf('sent')).toBe('background');
    expect(voiceOf('received')).toBe('background');
    expect(voiceOf('mycroft', { action: 'relay_merge' })).toBe('background');
    expect(voiceOf('mycroft')).toBe('background');
  });
  it('is a record for decisions, conflict outcomes and risk checks', () => {
    expect(voiceOf('decision')).toBe('record');
    expect(voiceOf('mycroft', { action: 'conflict' })).toBe('record');
    expect(voiceOf('mycroft', { action: 'risk_check' })).toBe('record');
    // Let through by a check that was not the operator's: background.
    expect(voiceOf('mycroft', { action: 'risk_check', routine: true })).toBe('background');
  });
  it('speaks to the operator when Mycroft answers on the general line', () => {
    expect(voiceOf('mycroft', { general: true })).toBe('speaks');
  });
});
