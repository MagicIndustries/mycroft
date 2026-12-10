// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { useEffect, useRef, type ComponentProps, type ReactNode } from 'react';
import { Dialog } from '@base-ui-components/react/dialog';
import { Button } from '../components/ui/button.js';

/**
 * Where focus goes: `false` to leave it alone, `true` for the default, a ref
 * to name an element, or a function given the interaction type. Unset is the
 * default, which is the right answer almost always.
 *
 * Derived from Base UI rather than restated, so it cannot drift from what is
 * actually accepted — restating it got the interaction-type union subtly
 * wrong on the first attempt.
 */
type FocusTarget = ComponentProps<typeof Dialog.Popup>['initialFocus'];

export interface DialogBaseProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  /**
   * What to focus when the dialog opens. Defaults to the first focusable
   * element in the panel — name one only when that is wrong (a destructive
   * confirm that should land on Cancel, a form whose second field is the
   * real subject).
   */
  initialFocus?: FocusTarget;
  /**
   * What to focus when it closes. Defaults to whatever had focus when the
   * dialog opened — the trigger, in the ordinary case.
   *
   * Honoured whichever way the frame is mounted (see the restore effect
   * below), with one fidelity limit in the function form: Base UI hands that
   * function the interaction type that closed the popup; the fallback path
   * runs after teardown with no interaction to report, so it passes `''` —
   * the union's own empty member. Returning an element or `false` behaves
   * exactly; branching on the argument does not.
   */
  finalFocus?: FocusTarget;
  /**
   * Replaces the panel's own size and position classes wholesale.
   *
   * Exists so a surface with genuinely different chrome — the command
   * palette, which is top-aligned, wider and has no padding of its own —
   * can reuse this frame rather than build a second one. Everything the
   * frame actually DOES (the inert background, the focus-restore fallback,
   * Escape and click-outside) is behaviour, not layout, and none of it is
   * worth re-deriving for the sake of a different `max-w`.
   *
   * Unset keeps the centred `max-w-md` panel every existing dialog has.
   */
  panelClassName?: string;
  /**
   * Renders the title for assistive technology only.
   *
   * The title element STAYS — `aria-labelledby` points at it, so removing it
   * to hide it would quietly leave the dialog unnamed. This adds `sr-only`
   * instead, which is the difference between hiding something and deleting
   * it. For a palette whose input already says what the surface is, a
   * visible heading is redundant chrome; the accessible name is not.
   */
  hideTitle?: boolean;
}

/**
 * `finalFocus` resolved to an element, or null for "leave focus alone".
 *
 * Mirrors Base UI's own union so a caller writes the prop once and gets the
 * same answer on both paths: absent or `true` means the element that had
 * focus when the dialog opened, `false` means nothing, a ref means its
 * current, and a function is called for one of those three.
 */
function resolveFinalFocus(
  finalFocus: FocusTarget,
  opener: HTMLElement | null,
): HTMLElement | null {
  if (finalFocus === false) return null;
  if (finalFocus === undefined || finalFocus === true) return opener;
  if (typeof finalFocus === 'function') {
    // '' is Base UI's own "no interaction type" member of the union, which is
    // the honest value here: this path runs after teardown, with no closing
    // interaction to report.
    const chosen = finalFocus('');
    if (chosen === false) return null;
    return chosen instanceof HTMLElement ? chosen : opener;
  }
  return finalFocus.current ?? null;
}

/**
 * The modal frame every dialog composes.
 *
 * Built on Base UI's dialog, which owns the parts that are not worth
 * hand-rolling: focus moves into the panel on open, is trapped while it is
 * open, and returns to the trigger on close; the page behind is inert and
 * does not scroll; Escape and click-outside dismiss.
 *
 * Two of those this component owns itself, because Base UI's versions are
 * correct for its own lifecycle and not for the one this kit's callers use:
 * the inert background, and the focus restore when the frame is unmounted
 * rather than closed. Both are commented where they are implemented.
 *
 * The trap is the reason for the dependency rather than ~60 lines of our own.
 * ComboboxField and TagsField render their popups through Combobox.Portal —
 * OUTSIDE this panel's DOM — so a trap that merely cycled within the panel
 * would lock a keyboard user out of any combobox opened inside a dialog.
 * Base UI's dialog knows about its own portalled descendants; a naive one
 * cannot.
 */
const DEFAULT_PANEL =
  'fixed left-1/2 top-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-lg border border-border bg-background p-6 shadow-lg';

export function DialogFrameBase({
  open,
  onClose,
  title,
  children,
  initialFocus,
  finalFocus,
  panelClassName,
  hideTitle = false,
}: DialogBaseProps) {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const finalFocusRef = useRef<FocusTarget>(finalFocus);
  finalFocusRef.current = finalFocus;

  // The page behind is made `inert` for as long as the dialog is open.
  //
  // Base UI marks outside content `aria-hidden` but not `inert`, so it is
  // hidden from assistive technology and still in the tab order. Measured in
  // a real browser (Playwright, real tab order — jsdom has none): tabbing
  // past the last control reached the trigger BEHIND the overlay, and
  // shift-tabbing from the first reached the surrounding page chrome. Focus
  // did come back, so it was a leak rather than a dead end — but a modal
  // whose background is tabbable is not trapped, which is the behaviour this
  // component exists to provide.
  //
  // The set is snapshotted when the dialog opens, on purpose: popups that
  // portal to <body> LATER — a ComboboxField's listbox is the case that
  // matters — must stay reachable, and they are, because they did not exist
  // when the snapshot was taken. Elements already containing a dialog are
  // skipped so a nested dialog does not inert its own parent.
  useEffect(() => {
    if (!open) return;
    let targets: Element[] = [];
    let alreadyInert: boolean[] = [];
    // One frame, because Base UI mounts the portal after this effect runs —
    // the popup ref is still null here. Without the wait the snapshot either
    // misses the portal (and inerts the dialog itself) or, if guarded on the
    // ref, silently does nothing at all. Both were observed; the second is
    // worse, because it looks like it works.
    const frame = requestAnimationFrame(() => {
      const panel = panelRef.current ?? document.querySelector('[role="dialog"]');
      targets = [...document.body.children].filter(
        (el) =>
          el.tagName !== 'SCRIPT' &&
          !(panel && el.contains(panel)) &&
          el.querySelector('[role="dialog"]') === null,
      );
      alreadyInert = targets.map((el) => el.hasAttribute('inert'));
      for (const el of targets) el.setAttribute('inert', '');
    });
    return () => {
      cancelAnimationFrame(frame);
      targets.forEach((el, i) => {
        if (!alreadyInert[i]) el.removeAttribute('inert');
      });
    };
  }, [open]);

  // Focus returns to whatever opened the dialog, if nothing else claimed it.
  //
  // Base UI restores focus itself on the open -> false transition, and where
  // that runs this layer stays out of the way. It does not always run: in the
  // page-builder's editor screen — a real app tree, ui 0.30.0, real Chromium —
  // closing a dialog left focus on <body>, and instrumenting HTMLElement.focus
  // showed why. Base UI made two focus() calls, both on nodes that were
  // already detached (the popup itself, and one of its focus guards) and none
  // on the element that opened the dialog. A keyboard user was returned to the
  // top of the document.
  //
  // The same dialog shape in a lighter tree restores correctly, so this is not
  // a property of how the frame is mounted; it is that Base UI's restore is
  // one thing this kit cannot rely on getting. So the kit owns a fallback,
  // which is the same conclusion 0.30.0 reached about the inert background one
  // layer down.
  //
  // The check is deferred to a task rather than run inline in the cleanup, and
  // that is load-bearing. Inline, this depended on the order React happens to
  // run cleanups in — the panel ref is already null, the page behind may still
  // be inert, and focusing into an inert subtree is a silent no-op. Both
  // orders were measured; the inline one failed exactly like having no layer
  // at all. Waiting for the teardown to settle and then looking at where focus
  // ACTUALLY ended removes the ordering question entirely.
  //
  // setTimeout, not requestAnimationFrame: rAF never fires in a hidden tab,
  // and this must not be one of the behaviours that silently depends on the
  // tab being visible.
  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement as HTMLElement | null;
    return () => {
      const target = resolveFinalFocus(finalFocusRef.current, opener);
      if (target === null) return;
      setTimeout(() => {
        // Someone else got there first — Base UI's own restore, an onClose
        // that moved focus deliberately, or another dialog that has since
        // opened. Only an outright drop is ours to fix.
        const now = document.activeElement;
        const dropped = now === null || now === document.body || !now.isConnected;
        if (!dropped) return;
        // A dialog whose onClose navigates away unmounts its own opener
        // (TemplateBuilderField's save flow does exactly this). Focus belongs
        // wherever the new screen put it, not on a detached node.
        if (target.isConnected) target.focus();
      }, 0);
    };
    // `open` alone, deliberately. The effect must capture the opener exactly
    // once, when the dialog opens — re-running it because `finalFocus` changed
    // identity (an inline arrow does, every render) would recapture from
    // inside the open panel and then "restore" focus to a field that is about
    // to be removed. `finalFocus` is read through a ref at cleanup time
    // instead, so a caller who changes it while the dialog is open gets the
    // value they set rather than the one they opened with.
  }, [open]);

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-50 bg-black/50" />
        <Dialog.Popup
          ref={panelRef}
          {...(initialFocus !== undefined ? { initialFocus } : {})}
          {...(finalFocus !== undefined ? { finalFocus } : {})}
          className={panelClassName ?? DEFAULT_PANEL}
        >
          {/* Renders the h2 and wires aria-labelledby — a real labelling
              relationship, where the hand-rolled frame duplicated the string
              into aria-label. */}
          <Dialog.Title className={hideTitle ? 'sr-only' : 'mb-4 text-lg font-semibold'}>
            {title}
          </Dialog.Title>
          {children}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export interface ConfirmProps {
  open: boolean;
  title: string;
  /** The consequence, plainly stated ("This permanently deletes 3 posts."). */
  message: string;
  confirmLabel?: string;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/** The destructive-action gate: nothing irreversible happens on one click. */
export function ConfirmBase({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  busy,
  onConfirm,
  onCancel,
}: ConfirmProps) {
  return (
    <DialogFrameBase open={open} onClose={onCancel} title={title}>
      <p className="mb-6 text-sm text-muted-foreground">{message}</p>
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onCancel} disabled={busy}>
          Cancel
        </Button>
        <Button
          className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
          onClick={onConfirm}
          disabled={busy}
        >
          {confirmLabel}
        </Button>
      </div>
    </DialogFrameBase>
  );
}
