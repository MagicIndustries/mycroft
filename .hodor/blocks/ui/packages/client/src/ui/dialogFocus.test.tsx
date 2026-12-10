// @vitest-environment jsdom
//
// DialogFrame's focus behaviour (registry .scratch/ui-dialog-focus/01). The
// defect this covers was invisible for months: no test failed, nothing was
// reported broken, and it only surfaced when a migration removed the single
// `autoFocus` that had been doing all the focus management for one dialog.
//
// WHAT IS DELIBERATELY NOT TESTED HERE: the focus trap. jsdom does not
// implement real tab order, so `userEvent.tab()` walks its own idea of the
// focusable set and would happily pass against a trap that does not exist —
// a test more dangerous than no test, because it would read as coverage. The
// trap is Base UI's, and it is verified in a real browser against the
// playbook's dialog story (see the effort's spec.md), including the case
// that ruled out hand-rolling: a ComboboxField popup portals OUTSIDE the
// panel, so a naive trap locks the user out of it.
//
// What IS asserted below is everything jsdom can observe honestly.
import { useRef, useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { DialogFrame } from './Dialog.js';
import type { DialogBaseProps } from './Dialog.js';

afterEach(cleanup);
// Base UI's scroll lock writes to document.body, which testing-library's
// cleanup does not own. Reset it so these tests do not inherit each other's
// body state.
afterEach(() => {
  document.body.style.overflow = '';
});

/** A dialog with a real trigger, so focus restore has somewhere to go back to. */
function Harness({ initialFocus }: { initialFocus?: React.RefObject<HTMLElement | null> }) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button type="button" onClick={() => setOpen(true)}>
        Open
      </button>
      <DialogFrame
        open={open}
        onClose={() => setOpen(false)}
        title="Edit thing"
        {...(initialFocus ? { initialFocus } : {})}
      >
        <input aria-label="First" />
        <input aria-label="Second" />
        <button type="button" onClick={() => setOpen(false)}>
          Done
        </button>
      </DialogFrame>
    </div>
  );
}

function NamedFocusHarness() {
  const second = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button type="button" onClick={() => setOpen(true)}>
        Open
      </button>
      <DialogFrame
        open={open}
        onClose={() => setOpen(false)}
        title="Edit thing"
        initialFocus={second}
      >
        <input aria-label="First" />
        <input aria-label="Second" ref={second} />
      </DialogFrame>
    </div>
  );
}

describe('DialogFrame — initial focus', () => {
  it('moves focus into the panel when it opens', async () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole('button', { name: 'Open' }));

    const panel = await screen.findByRole('dialog');
    await waitFor(() => expect(panel.contains(document.activeElement)).toBe(true));
  });

  it('does not leave focus on the trigger, behind the overlay', async () => {
    render(<Harness />);
    const trigger = screen.getByRole('button', { name: 'Open' });
    // Focus it first, as a browser does on mousedown — otherwise activeElement
    // was never the trigger and this passes against a dialog that moves no
    // focus at all. (It did, until a mutation run caught it.)
    trigger.focus();
    expect(document.activeElement).toBe(trigger);

    fireEvent.click(trigger);

    await screen.findByRole('dialog');
    await waitFor(() => expect(document.activeElement).not.toBe(trigger));
  });

  it('honours an initialFocus ref over the default first focusable', async () => {
    render(<NamedFocusHarness />);
    fireEvent.click(screen.getByRole('button', { name: 'Open' }));

    await screen.findByRole('dialog');
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('Second')));
  });
});

describe('DialogFrame — focus restore', () => {
  it('returns focus to the trigger when the dialog closes', async () => {
    render(<Harness />);
    const trigger = screen.getByRole('button', { name: 'Open' });
    // A real browser focuses a button on mousedown; fireEvent.click does not.
    // Without this the trigger was never the active element, so "restore to
    // the trigger" would be asserting against a state the browser never has.
    trigger.focus();
    fireEvent.click(trigger);
    const panel = await screen.findByRole('dialog');
    // Restore means nothing unless focus left in the first place — without
    // this the test passes against a dialog that never took focus.
    await waitFor(() => expect(panel.contains(document.activeElement)).toBe(true));

    fireEvent.click(screen.getByRole('button', { name: 'Done' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(trigger));
  });
});

/**
 * The conditional-mount shape: no `open` state at all, the frame is either
 * rendered or it is not. This is what six of the page-builder block's seven
 * dialogs do, and the ordinary React idiom whenever the panel's content is
 * derived from the thing that opened it. Base UI never sees an open → false
 * transition here, so its own restore never runs; the layer under test is
 * ours. See `.scratch/ui-dialog-restore/spec.md`.
 */
function UnmountHarness({ finalFocus }: { finalFocus?: DialogBaseProps['finalFocus'] }) {
  const [target, setTarget] = useState<string | null>(null);
  return (
    <div>
      <button type="button" onClick={() => setTarget('a thing')}>
        Open
      </button>
      <button type="button">Elsewhere</button>
      {target ? (
        <DialogFrame
          open
          onClose={() => setTarget(null)}
          title={`Edit ${target}`}
          {...(finalFocus !== undefined ? { finalFocus } : {})}
        >
          <input aria-label="First" />
          <button type="button" onClick={() => setTarget(null)}>
            Done
          </button>
        </DialogFrame>
      ) : null}
    </div>
  );
}

describe('DialogFrame — focus restore when the frame unmounts', () => {
  it('returns focus to the opener, though Base UI never sees a close', async () => {
    render(<UnmountHarness />);
    const trigger = screen.getByRole('button', { name: 'Open' });
    trigger.focus();
    fireEvent.click(trigger);

    const panel = await screen.findByRole('dialog');
    await waitFor(() => expect(panel.contains(document.activeElement)).toBe(true));

    fireEvent.click(screen.getByRole('button', { name: 'Done' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(trigger));
  });

  it('leaves focus alone when finalFocus is false', async () => {
    render(<UnmountHarness finalFocus={false} />);
    const trigger = screen.getByRole('button', { name: 'Open' });
    trigger.focus();
    fireEvent.click(trigger);
    const panel = await screen.findByRole('dialog');
    // Focus has to have LEFT the trigger for "did not come back" to mean
    // anything — without this the assertion below passes against a dialog
    // that never moved focus at all.
    await waitFor(() => expect(panel.contains(document.activeElement)).toBe(true));

    fireEvent.click(screen.getByRole('button', { name: 'Done' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(document.activeElement).not.toBe(trigger);
  });

  it('honours a finalFocus ref over the opener', async () => {
    function RefHarness() {
      const elsewhere = useRef<HTMLButtonElement>(null);
      const [target, setTarget] = useState<string | null>(null);
      return (
        <div>
          <button type="button" onClick={() => setTarget('a thing')}>
            Open
          </button>
          <button type="button" ref={elsewhere}>
            Elsewhere
          </button>
          {target ? (
            <DialogFrame open onClose={() => setTarget(null)} title="Edit" finalFocus={elsewhere}>
              <button type="button" onClick={() => setTarget(null)}>
                Done
              </button>
            </DialogFrame>
          ) : null}
        </div>
      );
    }
    render(<RefHarness />);
    const trigger = screen.getByRole('button', { name: 'Open' });
    trigger.focus();
    fireEvent.click(trigger);
    await screen.findByRole('dialog');

    fireEvent.click(screen.getByRole('button', { name: 'Done' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Elsewhere' })),
    );
  });

  it('does not chase an opener its own onClose unmounted', async () => {
    // The "save and navigate away" flow: the screen holding the trigger is
    // gone by the time the dialog closes. Focusing a detached node is a
    // silent no-op; the guard makes it an explicit one.
    function NavigatesAwayHarness() {
      const [screenName, setScreen] = useState<'editor' | 'list'>('editor');
      const [open, setOpen] = useState(false);
      if (screenName === 'list') return <button type="button">Back on the list</button>;
      return (
        <div>
          <button type="button" onClick={() => setOpen(true)}>
            Open
          </button>
          {open ? (
            <DialogFrame open onClose={() => setScreen('list')} title="Save">
              <button type="button" onClick={() => setScreen('list')}>
                Done
              </button>
            </DialogFrame>
          ) : null}
        </div>
      );
    }
    render(<NavigatesAwayHarness />);
    const trigger = screen.getByRole('button', { name: 'Open' });
    trigger.focus();
    fireEvent.click(trigger);
    await screen.findByRole('dialog');

    fireEvent.click(screen.getByRole('button', { name: 'Done' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    // No throw, and focus is left wherever the new screen put it.
    await screen.findByRole('button', { name: 'Back on the list' });
    expect(trigger.isConnected).toBe(false);
  });
});

describe('DialogFrame — dismissal still works', () => {
  it('closes on Escape', async () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole('button', { name: 'Open' }));
    const panel = await screen.findByRole('dialog');

    fireEvent.keyDown(panel, { key: 'Escape' });

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });
});

describe('DialogFrame — the page behind', () => {
  // The RELEASE of the lock is not asserted here. In jsdom the style stays on
  // <body> after the dialog unmounts — Base UI's cleanup path does not run to
  // completion without a real layout, and asserting either way from here
  // would be asserting about jsdom rather than about the dialog. Whether the
  // page scrolls again after closing is on the browser checklist in this
  // effort's spec.md, which is where that question can actually be answered.
  it('locks scrolling while the dialog is open', async () => {
    render(<Harness />);
    expect(document.body.style.overflow).not.toBe('hidden');

    fireEvent.click(screen.getByRole('button', { name: 'Open' }));
    await screen.findByRole('dialog');

    expect(document.body.style.overflow).toBe('hidden');
  });
});

describe('DialogFrame — the page behind is inert', () => {
  // This layer is OURS, not Base UI's, so unlike the trap it is ours to test.
  // Base UI marks outside content aria-hidden but not inert, so without this
  // the background stays in the tab order — measured in a real browser, where
  // tabbing past the last control reached the trigger behind the overlay.
  it('marks sibling content inert while open, and restores it on close', async () => {
    const outside = document.createElement('div');
    outside.innerHTML = '<button>behind</button>';
    document.body.appendChild(outside);
    try {
      render(<Harness />);
      expect(outside.hasAttribute('inert')).toBe(false);

      fireEvent.click(screen.getByRole('button', { name: 'Open' }));
      await screen.findByRole('dialog');
      await waitFor(() => expect(outside.hasAttribute('inert')).toBe(true));

      fireEvent.click(screen.getByRole('button', { name: 'Done' }));
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      await waitFor(() => expect(outside.hasAttribute('inert')).toBe(false));
    } finally {
      outside.remove();
    }
  });

  it('leaves content that was already inert alone', async () => {
    const outside = document.createElement('div');
    outside.setAttribute('inert', '');
    document.body.appendChild(outside);
    try {
      render(<Harness />);
      fireEvent.click(screen.getByRole('button', { name: 'Open' }));
      await screen.findByRole('dialog');
      await waitFor(() => expect(outside.hasAttribute('inert')).toBe(true));

      fireEvent.click(screen.getByRole('button', { name: 'Done' }));
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      // Still inert: it was not ours to clear.
      expect(outside.hasAttribute('inert')).toBe(true);
    } finally {
      outside.remove();
    }
  });

  it('does not inert the dialog itself', async () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole('button', { name: 'Open' }));
    const panel = await screen.findByRole('dialog');
    await waitFor(() => expect(document.querySelectorAll('[inert]').length).toBeGreaterThan(0));

    for (let node: Element | null = panel; node; node = node.parentElement) {
      expect(node.hasAttribute('inert')).toBe(false);
    }
  });
});

describe('DialogFrame — labelling', () => {
  it('is a dialog, labelled by its own title element rather than a duplicated string', async () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole('button', { name: 'Open' }));

    const panel = await screen.findByRole('dialog');
    const labelledBy = panel.getAttribute('aria-labelledby');
    expect(labelledBy).toBeTruthy();
    expect(document.getElementById(labelledBy as string)?.textContent).toBe('Edit thing');
    // The accessible name comes from the relationship, not a copy of the text.
    expect(panel.getAttribute('aria-label')).toBeNull();
  });

  it('renders nothing at all while closed', () => {
    render(<Harness />);
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('DialogFrame — chrome props (v0.41.0)', () => {
  // Both exist so the command palette can reuse this frame instead of
  // re-deriving its inert-background snapshot and focus-restore fallback,
  // which were measured into existence in a real browser. Rebuilding that is
  // exactly the duplication the shell primitives were collected to remove.
  function Chrome({ panelClassName, hideTitle }: { panelClassName?: string; hideTitle?: boolean }) {
    const [open, setOpen] = useState(false);
    return (
      <>
        <button type="button" onClick={() => setOpen(true)}>
          Open
        </button>
        <DialogFrame
          open={open}
          onClose={() => setOpen(false)}
          title="Search screens"
          panelClassName={panelClassName}
          hideTitle={hideTitle}
        >
          <p>body</p>
        </DialogFrame>
      </>
    );
  }

  it('keeps the default panel classes when neither prop is passed', async () => {
    render(<Chrome />);
    fireEvent.click(screen.getByRole('button', { name: 'Open' }));
    const panel = await screen.findByRole('dialog');
    expect(panel.className).toContain('max-w-md');
    expect(panel.className).toContain('-translate-y-1/2');
  });

  it('replaces the panel classes when panelClassName is passed', async () => {
    render(<Chrome panelClassName="fixed top-[12vh] max-w-xl" />);
    fireEvent.click(screen.getByRole('button', { name: 'Open' }));
    const panel = await screen.findByRole('dialog');
    expect(panel.className).toContain('max-w-xl');
    expect(panel.className).not.toContain('max-w-md');
  });

  it('shows the title by default', async () => {
    render(<Chrome />);
    fireEvent.click(screen.getByRole('button', { name: 'Open' }));
    const title = await screen.findByText('Search screens');
    expect(title.className).not.toContain('sr-only');
  });

  it('hides the title visually but KEEPS the labelling relationship', async () => {
    // Dropping the element would be the obvious way to hide it and would
    // silently un-name the dialog — aria-labelledby points at it.
    render(<Chrome hideTitle />);
    fireEvent.click(screen.getByRole('button', { name: 'Open' }));
    const panel = await screen.findByRole('dialog');
    const labelledBy = panel.getAttribute('aria-labelledby');
    expect(labelledBy).toBeTruthy();
    const title = document.getElementById(labelledBy as string);
    expect(title?.textContent).toBe('Search screens');
    expect(title?.className).toContain('sr-only');
  });
});
