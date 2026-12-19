// Whether a scrolling box is scrolled all the way down. New lines are followed
// only then: the operator's rule is that the window never moves while they
// have scrolled up to read something.

// Browsers report scroll positions as fractions at some zoom levels, so "all
// the way down" can be a pixel or two short of exact. This is that slack and
// nothing more: any deliberate scroll up is further than this.
const SLACK_PX = 2;

export function isAtBottom(scrollHeight: number, scrollTop: number, clientHeight: number): boolean {
  return scrollHeight - scrollTop - clientHeight <= SLACK_PX;
}

/**
 * Bring `target` to the top or bottom edge of `box` by scrolling `box` alone.
 * `scrollIntoView` is not used anywhere in the console: it scrolls every box
 * the element sits in, the page included, which is how the whole console came
 * to slide upward and leave the prompt part-way up the screen.
 */
export function scrollWithin(box: HTMLElement, target: HTMLElement, edge: 'start' | 'end'): void {
  const outer = box.getBoundingClientRect();
  const inner = target.getBoundingClientRect();
  box.scrollTop += edge === 'start' ? inner.top - outer.top : inner.bottom - outer.bottom;
}

/** The line the operator is reading from: the first one showing in the box, and where its top sits in it. */
export interface ReadingPlace {
  line: Element;
  /** The line's top, in px below the box's top; negative when it starts above it. */
  offset: number;
}

/** Which line is first in view in `box`, among the children of `list`; null when there is none. */
export function readingPlace(box: HTMLElement, list: Element | null): ReadingPlace | null {
  if (!list) return null;
  const top = box.getBoundingClientRect().top;
  for (const line of list.children) {
    const rect = line.getBoundingClientRect();
    if (rect.bottom > top) return { line, offset: rect.top - top };
  }
  return null;
}

/** Scroll `box` so that the line is where it was. Nothing is done when the line is gone. */
export function holdPlace(box: HTMLElement, place: ReadingPlace): void {
  if (!place.line.isConnected) return;
  const now = place.line.getBoundingClientRect().top - box.getBoundingClientRect().top;
  // Under half a pixel is the browser's own rounding, not a move.
  if (Math.abs(now - place.offset) >= 0.5) box.scrollTop += now - place.offset;
}

/**
 * Scroll `box` all the way down: past its last line and its own padding, so
 * that it then counts as at the bottom and goes on following new lines.
 * (Bringing the last line's edge into view stops short by the padding, and
 * the box then reads as scrolled up.)
 */
export function scrollToEnd(box: HTMLElement): void {
  box.scrollTop = box.scrollHeight;
}

/**
 * The box that scrolls `element`: the nearest one above it that scrolls up
 * and down, or the page itself when none does.
 */
export function scrollParent(element: Element): HTMLElement {
  for (let at = element.parentElement; at; at = at.parentElement) {
    const flow = getComputedStyle(at).overflowY;
    if ((flow === 'auto' || flow === 'scroll') && at.scrollHeight > at.clientHeight) return at;
  }
  return (document.scrollingElement ?? document.documentElement) as HTMLElement;
}
