/**
 * Mermaid diagram rendering, taken from mdhatter (its src/lib/mermaid.ts) with
 * its theme, spacing, cache, lazy drawing and zoom unchanged.
 *
 * Mermaid is by far the heaviest dependency in the app, so it is dynamically
 * imported the first time a document actually contains a diagram. A document
 * with no mermaid fences never pays for it.
 *
 * The theme is built on mermaid's "base" theme with explicit variables rather
 * than its bundled "dark" theme, which is blue-grey and clashes badly with
 * the purple accent.
 */

import { attachZoom } from './diagramZoom.js';
import { unpacked } from './render.js';

type MermaidApi = typeof import('mermaid')['default'];

let mermaid: MermaidApi | null = null;
let loading: Promise<MermaidApi> | null = null;
let seq = 0;

/**
 * mdhatter's colours, as the stylesheet beside this file defines them on a
 * rendered block (the --mdh-* properties). mdhatter reads them off the page;
 * here they are scoped to the block, so the same values are named directly.
 */
const TOKENS: Record<string, string> = {
  '--accent': '#a47bff',
  '--accent-deep': '#7c4dff',
  '--accent-bright': '#b795ff',
  '--surface-well': '#171a20',
  '--surface-raised': '#2b2f3a',
  '--surface-high': '#333846',
  '--text-primary': '#e8e6f0',
  '--text-secondary': '#a29fb5',
  '--hue-teal': '#5fd3c4',
  '--hue-amber': '#e2b366',
  '--hue-rose': '#ef7a92',
  '--font-ui':
    '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Inter", "Segoe UI", system-ui, sans-serif',
};

function token(name: string, fallback: string): string {
  return TOKENS[name] ?? fallback;
}

function themeVariables() {
  const accent = token('--accent', '#a47bff');
  const accentDeep = token('--accent-deep', '#7c4dff');
  const accentBright = token('--accent-bright', '#b795ff');
  const surfaceWell = token('--surface-well', '#14161b');
  const surfaceRaised = token('--surface-raised', '#272a35');
  const surfaceHigh = token('--surface-high', '#2d313d');
  const textPrimary = token('--text-primary', '#e8e6f0');
  const textSecondary = token('--text-secondary', '#a29fb5');
  const teal = token('--hue-teal', '#5fd3c4');
  const amber = token('--hue-amber', '#e2b366');
  const rose = token('--hue-rose', '#ef7a92');
  const fontUi = token('--font-ui', 'system-ui, sans-serif');

  return {
    darkMode: true,
    background: surfaceWell,
    fontFamily: fontUi,
    fontSize: '14px',

    /* Nodes */
    primaryColor: surfaceRaised,
    primaryTextColor: textPrimary,
    primaryBorderColor: accent,
    secondaryColor: surfaceHigh,
    secondaryTextColor: textPrimary,
    secondaryBorderColor: accentDeep,
    tertiaryColor: '#1b1e27',
    tertiaryTextColor: textSecondary,
    tertiaryBorderColor: '#3a3f4f',

    /* Edges and labels */
    lineColor: '#6a6480',
    textColor: textSecondary,
    edgeLabelBackground: surfaceWell,
    labelBackground: surfaceWell,
    labelTextColor: textPrimary,

    /* Notes */
    noteBkgColor: '#2a2338',
    noteTextColor: '#ded4ff',
    noteBorderColor: accentDeep,

    /* Clusters / subgraphs */
    clusterBkg: 'rgba(164,123,255,0.05)',
    clusterBorder: 'rgba(164,123,255,0.28)',
    titleColor: accentBright,

    /* Sequence diagrams */
    actorBkg: surfaceRaised,
    actorBorder: accent,
    actorTextColor: textPrimary,
    actorLineColor: '#514c66',
    signalColor: textSecondary,
    signalTextColor: textSecondary,
    activationBkgColor: accentDeep,
    activationBorderColor: accentBright,
    sequenceNumberColor: '#150d26',
    loopTextColor: textSecondary,

    /* Flowchart state */
    nodeBorder: accent,
    mainBkg: surfaceRaised,
    nodeTextColor: textPrimary,

    /* Gantt */
    taskBkgColor: surfaceRaised,
    taskTextColor: textPrimary,
    taskTextLightColor: textPrimary,
    taskTextOutsideColor: textSecondary,
    taskBorderColor: accent,
    activeTaskBkgColor: accentDeep,
    activeTaskBorderColor: accentBright,
    doneTaskBkgColor: '#2b3340',
    doneTaskBorderColor: '#4c5568',
    critBkgColor: rose,
    critBorderColor: rose,
    gridColor: '#33384a',
    todayLineColor: accentBright,
    sectionBkgColor: 'rgba(255,255,255,0.025)',
    sectionBkgColor2: 'rgba(255,255,255,0.05)',
    altSectionBkgColor: 'transparent',

    /* State / class / ER diagrams */
    classText: textPrimary,
    attributeBackgroundColorOdd: 'rgba(255,255,255,0.02)',
    attributeBackgroundColorEven: 'transparent',

    /* Pie / quadrant accents — a purple-led ramp */
    pie1: accent,
    pie2: teal,
    pie3: amber,
    pie4: '#7f9cf5',
    pie5: rose,
    pie6: '#9f7aea',
    pie7: '#4fd1c5',
    pie8: '#f6ad55',
    pieTitleTextColor: textPrimary,
    pieSectionTextColor: '#150d26',
    pieLegendTextColor: textSecondary,
    pieStrokeColor: surfaceWell,
    pieOuterStrokeColor: surfaceWell,

    /* Git graph */
    git0: accent,
    git1: teal,
    git2: amber,
    git3: '#7f9cf5',
    git4: rose,
    gitBranchLabel0: '#150d26',
    gitBranchLabel1: '#0d1f1c',
    commitLabelColor: textPrimary,
    commitLabelBackground: surfaceWell,
  };
}

async function loadMermaid(): Promise<MermaidApi> {
  if (mermaid) return mermaid;
  if (loading) return loading;

  loading = (async () => {
    const api = (await import('mermaid')).default;
    api.initialize({
      startOnLoad: false,
      // Diagrams come from files the user opened; treat them as trusted
      // enough to render labels, but mermaid still escapes raw HTML.
      securityLevel: 'strict',
      // Errors are surfaced by us, not by mermaid injecting into the DOM.
      suppressErrorRendering: true,
      theme: 'base',
      themeVariables: themeVariables(),
      flowchart: {
        curve: 'basis',
        padding: 16,
        nodeSpacing: 44,
        rankSpacing: 52,
        useMaxWidth: false,
        htmlLabels: true,
      },
      sequence: {
        actorMargin: 46,
        boxMargin: 12,
        messageMargin: 38,
        mirrorActors: false,
        useMaxWidth: false,
      },
      gantt: { useMaxWidth: false, barHeight: 22, barGap: 6, fontSize: 12 },
      er: { useMaxWidth: false },
      journey: { useMaxWidth: false },
      class: { useMaxWidth: false },
      state: { useMaxWidth: false },
      pie: { useMaxWidth: false },
    });
    mermaid = api;
    return api;
  })();

  return loading;
}

export interface DiagramResult {
  ok: boolean;
  /** SVG markup on success, or an error message on failure. */
  svg?: string;
  error?: string;
}

/**
 * Rendered SVG keyed by diagram source.
 *
 * Laying out a diagram is by far the most expensive thing this app does —
 * measured at ~170ms each, so a document with eight of them costs over a
 * second. Without a cache that bill is paid again every single time the
 * rendered pane is rebuilt: switching back from source mode, and after every
 * edit in split view. Since a diagram's output depends only on its source
 * text, the result is worth keeping.
 */
interface CacheEntry {
  svg: string;
  id: string;
  /** Natural size, used to reserve space before a diagram is drawn. */
  width: number;
  height: number;
}

const cache = new Map<string, CacheEntry>();

/**
 * Natural size from the SVG's viewBox. Mermaid always emits one, and unlike
 * the width attribute it is unaffected by the useMaxWidth setting.
 */
function sizeOf(svg: string): { width: number; height: number } {
  const match = svg.match(/viewBox="([^"]+)"/);
  if (match) {
    const [, , width = 0, height = 0, ...rest] = (match[1] ?? '').split(/[\s,]+/).map(Number);
    if (rest.length === 0 && width > 0 && height > 0) return { width, height };
  }
  return { width: 0, height: 0 };
}

/** Known rendered height for a diagram, or null if it has never been drawn. */
export function cachedHeight(definition: string): number | null {
  const entry = cache.get(definition);
  return entry && entry.height > 0 ? entry.height : null;
}

/** Plenty for any real document; bounded so long sessions cannot grow forever. */
const MAX_CACHED = 150;

function remember(definition: string, entry: CacheEntry) {
  if (cache.size >= MAX_CACHED) {
    // Map iterates in insertion order, so this drops the oldest.
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(definition, entry);
}

/**
 * Reuse a cached SVG under a fresh element id.
 *
 * Mermaid derives its internal ids — arrowhead markers, gradients, clip paths —
 * from the root id it was given, so swapping that one string through the markup
 * re-namespaces the whole diagram. Without this, two copies of the same diagram
 * in one document would collide on those ids and the second could pick up the
 * first's definitions.
 */
function reissue(entry: CacheEntry): string {
  const freshId = `mdh-diagram-${++seq}`;
  return entry.svg.split(entry.id).join(freshId);
}

/** Render one diagram definition to SVG. Never throws. */
export async function renderDiagram(definition: string): Promise<DiagramResult> {
  const cached = cache.get(definition);
  if (cached) return { ok: true, svg: reissue(cached) };

  try {
    const api = await loadMermaid();
    const id = `mdh-diagram-${++seq}`;
    // `parse` gives a clean syntax error before render pollutes anything.
    await api.parse(definition);
    const { svg } = await api.render(id, definition);
    remember(definition, { svg, id, ...sizeOf(svg) });
    return { ok: true, svg };
  } catch (e) {
    const message = e instanceof Error ? e.message : typeof e === 'string' ? e : 'Unknown error';
    return { ok: false, error: message.trim() };
  }
}

/** Drop cached SVGs — used when the theme changes and they must be redrawn. */
export function clearDiagramCache() {
  cache.clear();
}

/** Space held for a diagram that has never been drawn and whose size is unknown. */
const UNKNOWN_HEIGHT = 220;

/** How far outside the viewport a diagram starts rendering, in pixels. */
const PRERENDER_MARGIN = 800;

/** Draw one placeholder in place. */
async function renderInto(block: HTMLElement, isStale: () => boolean) {
  const definition = unpacked(block.dataset.mermaid);
  const result = await renderDiagram(definition);
  if (isStale() || !block.isConnected) return;

  block.classList.remove('is-pending');
  if (result.ok && result.svg) {
    // The SVG lives in its own viewport so the diagram can be scrolled or
    // scaled independently of the block, which carries the toolbar.
    const viewport = document.createElement('div');
    viewport.className = 'mermaid-viewport';
    viewport.innerHTML = result.svg;
    block.replaceChildren(viewport);
    block.classList.add('is-rendered');
    // The reservation has done its job; let the real diagram set the height.
    block.style.minHeight = '';
    attachZoom(block, definition);
  } else {
    block.classList.add('is-error');
    block.style.minHeight = '';
    const title = document.createElement('div');
    title.className = 'mermaid-error-title';
    title.textContent = 'Diagram could not be rendered';
    const detail = document.createElement('div');
    detail.className = 'mermaid-error-detail';
    detail.textContent = result.error ?? 'Unknown error';
    block.replaceChildren(title, detail);
  }
}

export interface RenderAllOptions {
  /** Draw diagrams as they approach the viewport rather than all at once. */
  lazy?: boolean;
  /** The scrolling element diagrams are measured against. */
  root?: HTMLElement | null;
}

/**
 * Render the mermaid placeholders inside a container.
 *
 * Eagerly, this walks them in document order — sequential rather than parallel
 * because mermaid shares a single hidden measurement node and races produce
 * mis-sized diagrams.
 *
 * Lazily, each one is drawn as it approaches the viewport. Laying out a diagram
 * costs roughly 170ms, so a long document full of them is otherwise unusable
 * for a second or more before anything appears.
 *
 * Either way every placeholder first reserves vertical space: its previously
 * measured height when we have drawn it before, and a fixed estimate when we
 * have not. Without that, diagrams appearing later would shift the text under
 * the reader and fight the restored reading position.
 *
 * Returns a disposer that must be called before the container is re-rendered.
 */
export function renderAllDiagrams(
  container: HTMLElement,
  isStale: () => boolean,
  options: RenderAllOptions = {},
): () => void {
  const blocks = Array.from(
    container.querySelectorAll<HTMLElement>('.mermaid-block[data-mermaid]'),
  );
  const first = blocks[0];
  if (!first) return () => {};

  // A reservation is placed on the block, which is border-box and padded, but
  // the height we cached is the diagram alone. Measure the padding once —
  // every block shares a class, so one sample covers all of them.
  const sample = getComputedStyle(first);
  const chrome = parseFloat(sample.paddingTop || '0') + parseFloat(sample.paddingBottom || '0');

  for (const block of blocks) {
    const known = cachedHeight(unpacked(block.dataset.mermaid));
    block.style.minHeight = known ? `${Math.round(known + chrome)}px` : `${UNKNOWN_HEIGHT}px`;
  }

  if (!options.lazy) {
    void (async () => {
      for (const block of blocks) {
        if (isStale()) return;
        await renderInto(block, isStale);
      }
    })();
    return () => {};
  }

  // Rendering stays serialised even though requests arrive from the observer,
  // for the same shared-measurement-node reason as the eager path.
  const queue: HTMLElement[] = [];
  let draining = false;

  async function drain() {
    if (draining) return;
    draining = true;
    while (queue.length > 0 && !isStale()) {
      await renderInto(queue.shift()!, isStale);
    }
    draining = false;
  }

  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        observer.unobserve(entry.target);
        queue.push(entry.target as HTMLElement);
      }
      if (queue.length > 0) void drain();
    },
    { root: options.root ?? null, rootMargin: `${PRERENDER_MARGIN}px 0px` },
  );

  for (const block of blocks) observer.observe(block);
  return () => observer.disconnect();
}

export const isMermaidLoaded = () => mermaid !== null;
