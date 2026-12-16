import { describe, expect, it } from 'vitest';
import type { ThreadTree } from '@app/shared/thread/threadConsole.js';
import { foldTree } from './treeModel.js';

const node = (id: string, kind: 'thread' | 'session' | 'agent', day: number) => ({
  id,
  kind,
  owner: (id === 't8' ? 'mycroft' : 'operator') as 'mycroft' | 'operator',
  label: id,
  state: 'idle',
  detail: null,
  startedAt: new Date(`2026-12-${day}`),
  endedAt: null,
  commands: 0,
});
const link = (from: string, to: string, kind: ThreadTree['links'][number]['kind']) => ({
  from,
  to,
  kind,
  relation: kind === 'split' ? ('blocking' as const) : null,
  count: 2,
});

describe('the thread tree', () => {
  it('hangs split threads, sessions and sub-agents under what they came from', () => {
    const roots = foldTree({
      nodes: [
        node('t1', 'thread', 10),
        node('t2', 'thread', 11),
        node('t3', 'thread', 12),
        node('s5', 'session', 10),
        node('s6', 'session', 11),
        node('a5-x', 'agent', 10),
      ],
      links: [
        link('t1', 't2', 'split'),
        link('t1', 's5', 'works_for'),
        link('t2', 's6', 'works_for'),
        link('s5', 'a5-x', 'spawned'),
        link('s5', 's6', 'messaged'),
      ],
    });
    expect(roots.map((r) => r.node.id)).toEqual(['t3', 't1']);
    const t1 = roots[1];
    expect(t1?.children.map((c) => c.node.id)).toEqual(['t2', 's5']);
    expect(t1?.children[0]?.via?.relation).toBe('blocking');
    expect(t1?.children[1]?.children.map((c) => c.node.id)).toEqual(['a5-x']);
    expect(t1?.children[1]?.messaged).toEqual([{ label: 's6', count: 2 }]);
  });
  it('puts a thread whose parent is not in the graph at the top, and survives a loop', () => {
    const roots = foldTree({
      nodes: [node('t1', 'thread', 10), node('t2', 'thread', 11), node('t9', 'thread', 12)],
      links: [link('t1', 't2', 'split'), link('t2', 't1', 'split'), link('t7', 't9', 'split')],
    });
    expect(roots.map((r) => r.node.id)).toEqual(['t9']);
  });
  it("leaves Mycroft's own threads out unless asked for", () => {
    const tree = {
      nodes: [node('t1', 'thread', 10), node('t8', 'thread', 9)],
      links: [{ from: 't8', to: 't1', kind: 'acted_on' as const, relation: null, count: 4 }],
    };
    expect(foldTree(tree, false).map((r) => r.node.id)).toEqual(['t1']);
    const shown = foldTree(tree, true);
    expect(shown.map((r) => r.node.id)).toEqual(['t1', 't8']);
    expect(shown[1]?.messaged).toEqual([{ label: 't1', count: 4 }]);
  });
});
