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
