import { describe, expect, it } from 'vitest';
import { harnessNotice, promptKind } from './promptKind.js';

describe('promptKind', () => {
  it('takes a plain line as typed', () => {
    expect(promptKind('add a layout note')).toBe('typed');
  });
  it('knows bus mail and a helper handing back', () => {
    expect(promptKind('<mycroft-message from="t3">\nhello\n</mycroft-message>')).toBe('mail');
    expect(promptKind('<agent-message id="a1">done</agent-message>')).toBe('helper');
  });
  it('knows a notice the harness wrote, as recorded from a Monitor expiring', () => {
    const notice =
      '<task-notification>\n<task-id>brjhdh71e</task-id>\n<summary>Monitor event: "placeholder"</summary>\n<event>[Monitor expired after 1s with no events delivered.]</event>\n</task-notification>';
    expect(promptKind(notice)).toBe('harness');
    expect(harnessNotice(notice)).toBe(
      'Claude Code told the session: Monitor event: "placeholder"',
    );
  });
  it('still takes a typed line that mentions a tag later on as typed', () => {
    expect(promptKind('what does <task-notification> mean?')).toBe('typed');
  });
});
