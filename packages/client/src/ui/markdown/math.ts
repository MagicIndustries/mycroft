// Maths, drawn by KaTeX with mdhatter's settings (its src/lib/math.ts). KaTeX
// and its stylesheet are fetched the first time a block holds any maths.

import { unpacked } from './render.js';

type KatexApi = typeof import('katex')['default'];

let katex: KatexApi | null = null;
let loading: Promise<KatexApi> | null = null;

async function loadKatex(): Promise<KatexApi> {
  if (katex) return katex;
  if (loading) return loading;
  loading = (async () => {
    const [api] = await Promise.all([
      import('katex').then((m) => m.default),
      import('katex/dist/katex.min.css'),
    ]);
    katex = api;
    return api;
  })();
  return loading;
}

/** Fill every maths placeholder inside a container. Never throws. */
export async function renderAllMath(container: HTMLElement, isStale: () => boolean): Promise<void> {
  const nodes = Array.from(container.querySelectorAll<HTMLElement>('.math-node'));
  if (nodes.length === 0) return;
  let api: KatexApi;
  try {
    api = await loadKatex();
  } catch {
    return;
  }
  if (isStale()) return;

  for (const node of nodes) {
    const block = node.dataset.mathBlock;
    const source = unpacked(node.dataset.mathInline ?? block);
    try {
      api.render(source, node, {
        displayMode: block !== undefined,
        throwOnError: false,
        strict: 'ignore',
        output: 'html',
      });
    } catch (e) {
      node.className = 'math-error';
      node.textContent = `math error: ${e instanceof Error ? e.message : String(e)}`;
    }
  }
}
