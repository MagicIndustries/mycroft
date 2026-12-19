/**
 * Per-diagram zoom, taken from mdhatter (its src/lib/diagramZoom.ts).
 *
 * The interaction is Cmd/Ctrl + scroll over a diagram, chosen because a
 * trackpad pinch on macOS is delivered as a `wheel` event with `ctrlKey` set —
 * so the same handler gives both an explicit modifier gesture and natural
 * pinch-to-zoom, with no gesture-recogniser of our own. A hover toolbar covers
 * the mouse-only case, and double-click resets.
 *
 * Levels are keyed by the diagram's source text rather than its position, so
 * editing a paragraph elsewhere in the document does not reset the zoom of a
 * diagram you have already framed.
 */

const MIN_ZOOM = 0.25;
const MAX_ZOOM = 5;
const STEP = 1.15;

/** Zoom level per diagram definition, for the lifetime of the session. */
const levels = new Map<string, number>();

const clamp = (n: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, n));

/**
 * The diagram's intrinsic width in CSS pixels. The viewBox is the most
 * reliable source: mermaid always sets it, and unlike the width attribute it
 * is not affected by the useMaxWidth setting.
 */
function naturalWidth(svg: SVGSVGElement): number {
  const viewBox = svg.getAttribute('viewBox');
  if (viewBox) {
    const width = Number(viewBox.split(/[\s,]+/)[2]);
    if (width > 0) return width;
  }
  const attr = Number((svg.getAttribute('width') ?? '').replace(/px$/, ''));
  if (attr > 0) return attr;
  return svg.getBoundingClientRect().width || 600;
}

function apply(block: HTMLElement, scale: number) {
  const svg = block.querySelector('svg');
  if (!(svg instanceof SVGSVGElement)) return;

  const base = Number(block.dataset.naturalWidth) || naturalWidth(svg);
  block.dataset.naturalWidth = String(base);

  // Mermaid may leave a max-width behind; it would cap the zoom.
  svg.style.maxWidth = 'none';
  svg.style.width = `${Math.round(base * scale)}px`;
  svg.style.height = 'auto';

  const readout = block.querySelector<HTMLElement>('.mermaid-zoom-level');
  if (readout) readout.textContent = `${Math.round(scale * 100)}%`;
  block.classList.toggle('is-zoomed', Math.abs(scale - 1) > 0.001);
}

function level(definition: string): number {
  return levels.get(definition) ?? 1;
}

function setLevel(block: HTMLElement, definition: string, scale: number) {
  const next = clamp(scale);
  levels.set(definition, next);
  apply(block, next);
}

/**
 * Attach zoom behaviour and the hover toolbar to a freshly rendered diagram.
 * Safe to call again after a re-render; the stored level is reapplied.
 */
export function attachZoom(block: HTMLElement, definition: string) {
  const toolbar = document.createElement('div');
  toolbar.className = 'mermaid-tools';
  toolbar.innerHTML = `
    <button type="button" data-zoom="out" title="Zoom out" aria-label="Zoom out">&minus;</button>
    <button type="button" data-zoom="reset" class="mermaid-zoom-level" title="Reset zoom">100%</button>
    <button type="button" data-zoom="in" title="Zoom in" aria-label="Zoom in">+</button>
  `;
  block.appendChild(toolbar);

  toolbar.addEventListener('click', (event) => {
    const button = (event.target as HTMLElement).closest<HTMLElement>('[data-zoom]');
    if (!button) return;
    event.preventDefault();
    const current = level(definition);
    const next =
      button.dataset.zoom === 'in'
        ? current * STEP
        : button.dataset.zoom === 'out'
          ? current / STEP
          : 1;
    setLevel(block, definition, next);
  });

  block.addEventListener(
    'wheel',
    (event) => {
      // Plain scrolling must keep scrolling the page.
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      // The document-width gesture uses the same modifier, so a diagram must
      // consume the event rather than let it widen the text column too.
      event.stopPropagation();

      // Trackpad pinch reports fine-grained deltas; a mouse wheel reports
      // coarse ones. Scaling by the delta keeps both feeling proportional.
      const factor = Math.exp(-event.deltaY * 0.002);
      setLevel(block, definition, level(definition) * factor);
    },
    { passive: false },
  );

  block.addEventListener('dblclick', (event) => {
    if ((event.target as HTMLElement).closest('.mermaid-tools')) return;
    setLevel(block, definition, 1);
  });

  apply(block, level(definition));
}

/** Forget every stored level — used when the layout mode changes. */
export function resetAllZoom() {
  levels.clear();
}
