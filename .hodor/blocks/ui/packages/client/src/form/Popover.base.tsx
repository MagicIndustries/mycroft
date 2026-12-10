// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { useRef, useState, type CSSProperties, type ElementType, type ReactNode } from 'react';

export interface PopoverProps {
  /** The host — what the card anchors to (a chip, a bar, a glyph). */
  children: ReactNode;
  /** The card. Interactive content works: the card stays open under the pointer. */
  content: ReactNode;
  side?: 'top' | 'bottom';
  align?: 'start' | 'center' | 'end';
  /** Card sizing/layout extras (width clamps etc.). */
  cardClassName?: string;
  /** Host wrapper extras. */
  className?: string;
  /**
   * Inline styles for the host — the per-item positioning a class cannot
   * express (a gantt milestone's `left: '42%'`, a bar's `left/width/top` and
   * `--bar-progress`). Merged after the kit's own inline styles so the
   * caller's values win.
   */
  style?: CSSProperties;
  /**
   * The host element. Defaults to `'span'`; a gantt bar needs `'li'` so it
   * stays a real list item among its siblings. Deliberately just an element
   * name, not a full polymorphic-component generic: that would also type
   * the chosen element's own attributes (e.g. `<li>`'s), which is more than
   * this ticket asks for. The documented `style`/`className` surface is
   * still the only supported way to reach the host — pass drag handlers or
   * other element-specific props on `children`/`content` instead, or in the
   * app's own wrapper around this component.
   */
  as?: ElementType;
  /**
   * Controlled open for one-open-at-a-time groups (a gantt row of bars);
   * omit for self-managed hover/focus stickiness.
   */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** ARIA role of the card. */
  role?: 'tooltip' | 'dialog';
}

/**
 * The hover popover (ported from the emagineer hub's gantt glance cards):
 * an accent-bordered surface card that reveals instantly on hover/focus and
 * closes on a delay, so the pointer can travel from host to card — an
 * invisible halo bridges the gap, and the card holds itself open while the
 * pointer is over it (sticky, ~300ms grace). The HOST rises above its
 * siblings while showing, because transformed siblings otherwise trap the
 * card's z-index inside their stacking context and steal its events.
 *
 * The irony: this kept the gantt's look, its close grace and its z-escape,
 * but dropped the one thing the gantt's own hosts need — the milestone is a
 * `<span>` positioned by `style={{ left: '42%' }}`, and the bar is an `<li>`
 * carrying `left/width/top`/`--bar-progress` plus drag handlers. Upstreamed
 * from that gantt, this component could not — until `as`/`style` below — be
 * adopted by the very hosts it was generalised from.
 *
 * Not carried by `as`/`style`: the gantt also flips its card above/below via
 * a *contextual* CSS rule (`.pl-gantt__lane:nth-of-type(-n+2) .pl-gantt__bar-pop`
 * — "am I in one of the first two lanes"). That has no static prop form; an
 * app needs it, it becomes a computed `side`/`cardClassName` value in JSX,
 * not a straight hand-over from the old CSS.
 */
const CLOSE_DELAY_MS = 300;

const sideClass = { top: 'bottom-full mb-2', bottom: 'top-full mt-2' } as const;
const alignClass = {
  start: 'left-0',
  center: 'left-1/2 -translate-x-1/2',
  end: 'right-0',
} as const;

export function PopoverBase({
  children,
  content,
  side = 'top',
  align = 'center',
  cardClassName = '',
  className = '',
  style,
  as: Host = 'span',
  open,
  onOpenChange,
  role = 'tooltip',
}: PopoverProps) {
  const [selfOpen, setSelfOpen] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isOpen = open ?? selfOpen;
  const set = (next: boolean) => {
    onOpenChange?.(next);
    if (open === undefined) setSelfOpen(next);
  };
  const enter = () => {
    if (timer.current) clearTimeout(timer.current);
    set(true);
  };
  const leave = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => set(false), CLOSE_DELAY_MS);
  };

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: the handlers only manage popover stickiness; interactive content stays real controls.
    <Host
      className={`relative inline-block ${isOpen ? 'z-[60]' : ''} ${className}`}
      style={style}
      data-open={isOpen ? '' : undefined}
      onMouseEnter={enter}
      onMouseLeave={leave}
      onFocus={enter}
      onBlur={leave}
    >
      {children}
      <span
        role={role}
        className={
          `absolute z-40 flex flex-col gap-1.5 whitespace-normal rounded-[10px] border ` +
          `border-[var(--primary)] bg-popover px-3 py-2 text-left text-[12.5px] font-medium ` +
          `leading-[1.45] text-popover-foreground shadow-[0_8px_24px_rgba(20,20,40,0.14)] ` +
          `before:absolute before:-inset-3 before:-z-10 before:content-[''] ` +
          `${sideClass[side]} ${alignClass[align]} ` +
          (isOpen
            ? 'pointer-events-auto opacity-100 transition-opacity duration-150 '
            : 'pointer-events-none opacity-0 transition-opacity delay-200 duration-150 ') +
          cardClassName
        }
      >
        {content}
      </span>
    </Host>
  );
}
