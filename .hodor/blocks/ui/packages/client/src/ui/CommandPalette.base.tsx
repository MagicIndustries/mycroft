// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { useEffect, useId, useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { cn } from '../lib/utils.js';
import { DialogFrame } from './Dialog.js';
import { filterDestinations, type Destination } from './navDestinations.js';

// Top-aligned and wider than a normal dialog: a palette is a list you read
// downward, and centring it puts the results where the page content was. No
// padding of its own — the input and the list own their own spacing, and a
// gap between the panel edge and a full-width highlighted row would read as
// a border.
const PALETTE_PANEL =
  'fixed left-1/2 top-[12vh] z-50 w-[calc(100%-2rem)] max-w-xl -translate-x-1/2 overflow-hidden rounded-lg border border-border bg-background shadow-lg';

/**
 * Type a screen's name, press Enter, land on it.
 *
 * Deliberately NOT router-aware: it takes `onSelect` rather than calling
 * `useNavigate` itself. Three reasons, in order of how much they matter —
 * it follows the block's own convention (`can` is a prop on AdminShell,
 * `UserMenu` takes `onSignOut` rather than reaching for an auth store); it
 * keeps the component renderable in the playbook, which has no router; and
 * it makes every test above a question about this component rather than
 * about routing.
 *
 * `destinations` is likewise given, never derived. AdminShell hands it the
 * SAME already-filtered list the rail renders, so the palette cannot
 * advertise a screen the rail hides.
 */
export function CommandPaletteBase({
  open,
  onClose,
  destinations,
  onSelect,
  placeholder = 'Search screens…',
}: {
  open: boolean;
  onClose: () => void;
  destinations: Destination[];
  onSelect: (destination: Destination) => void;
  placeholder?: string;
}) {
  const listId = useId();
  const optionId = useId();
  const [query, setQuery] = useState('');
  const [highlight, setHighlight] = useState(0);
  const results = useMemo(() => filterDestinations(destinations, query), [destinations, query]);

  // A fresh open is a fresh search. Reopening onto the previous query — and
  // the previous highlight, pointing at whatever now sits at that index — is
  // how Enter opens a screen the user never looked at.
  useEffect(() => {
    if (open) {
      setQuery('');
      setHighlight(0);
    }
  }, [open]);

  const move = (delta: number) => {
    if (results.length === 0) return;
    // Wrapping, so neither end is a dead stop: arrowing past the last result
    // to reach the first is faster than reversing direction through a list
    // you have already read.
    setHighlight((prev) => (prev + delta + results.length) % results.length);
  };

  const choose = (destination: Destination | undefined) => {
    if (!destination) return;
    onSelect(destination);
    onClose();
  };

  return (
    <DialogFrame
      open={open}
      onClose={onClose}
      title="Search screens"
      hideTitle
      panelClassName={PALETTE_PANEL}
    >
      <div className="flex items-center gap-2 border-b border-border px-4">
        <Search className="size-4 shrink-0 text-muted-foreground" />
        <input
          type="text"
          role="combobox"
          aria-expanded="true"
          aria-controls={listId}
          aria-activedescendant={results.length > 0 ? `${optionId}-${highlight}` : undefined}
          aria-autocomplete="list"
          aria-label="Search screens"
          autoComplete="off"
          placeholder={placeholder}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            // Back to the top on every keystroke. The highlight is an index,
            // and an index into a list that just changed names a different
            // screen than the one the user was looking at.
            setHighlight(0);
          }}
          onKeyDown={(event) => {
            if (event.key === 'ArrowDown') {
              event.preventDefault();
              move(1);
            } else if (event.key === 'ArrowUp') {
              event.preventDefault();
              move(-1);
            } else if (event.key === 'Enter') {
              event.preventDefault();
              choose(results[highlight]);
            }
            // Escape is deliberately absent: DialogFrame already closes on
            // it, and handling it here too would be a second answer to the
            // same question.
          }}
          className="w-full bg-transparent py-3 text-sm outline-none placeholder:text-muted-foreground"
        />
      </div>

      {/* Polite, not assertive: the count changes on every keystroke, and an
          assertive region would interrupt the user mid-word to tell them
          something they are still in the middle of causing. */}
      <div aria-live="polite" className="sr-only">
        {results.length} {results.length === 1 ? 'result' : 'results'}
      </div>

      {results.length === 0 ? (
        <p className="px-4 py-6 text-center text-sm text-muted-foreground">No matches.</p>
      ) : (
        // `div`, not `ul`: role="listbox" is an interactive ARIA role, and a
        // `ul` carries a non-interactive semantic mapping of its own
        // (`noNoninteractiveElementToInteractiveRole`) — a `div` has none to
        // override, exactly the `<span role="button">` shape the rule wants.
        // Tailwind's preflight already zeroes list styling everywhere else in
        // this block, so nothing here relied on `ul`'s defaults anyway.
        <div
          id={listId}
          role="listbox"
          aria-label="Screens"
          className="max-h-80 overflow-y-auto py-1"
        >
          {results.map((destination, index) => {
            const Icon = destination.icon;
            const isHighlighted = index === highlight;
            const where = [destination.area, destination.group].filter(Boolean).join(' › ');
            return (
              // Keyboard operation of this row is not this row's job — the
              // input above owns it (ArrowUp/ArrowDown/Enter), pointing here
              // via aria-activedescendant. This option is never focused (see
              // the tabIndex note below), so an onKeyDown here would never
              // fire; a "real" one would only duplicate the input's handler
              // or, worse, silently do nothing.
              // biome-ignore lint/a11y/useKeyWithClickEvents: input owns keys
              <div
                key={destination.to}
                id={`${optionId}-${index}`}
                role="option"
                aria-selected={isHighlighted}
                // tabIndex={-1}, not 0: this is the aria-activedescendant
                // pattern (see the input above), where the combobox owns
                // focus and keyboard handling for the whole list, and the
                // options are never in the tab order or individually
                // focused — that is what "activedescendant" means. The
                // negative tabIndex exists only to satisfy
                // `useFocusableInteractive`'s check that an interactive role
                // is a real focus target; onMouseDown below stops a click
                // from moving DOM focus onto it and away from the input,
                // which is the one thing a real tabIndex would otherwise do.
                tabIndex={-1}
                onMouseDown={(event) => event.preventDefault()}
                // Pointer move rather than enter/leave: the highlight should
                // follow the mouse without fighting the arrow keys, and
                // onMouseEnter alone leaves it stuck when the pointer is
                // already over a row the keyboard just moved away from.
                onMouseMove={() => setHighlight(index)}
                onClick={() => choose(destination)}
                className={cn(
                  'flex cursor-pointer items-center gap-3 px-4 py-2 text-sm',
                  isHighlighted ? 'bg-secondary text-secondary-foreground' : 'text-foreground',
                )}
              >
                {Icon ? <Icon className="size-4 shrink-0 text-muted-foreground" /> : null}
                <span className="truncate">{destination.label}</span>
                {where ? (
                  <span className="ml-auto shrink-0 truncate text-xs text-muted-foreground">
                    {where}
                  </span>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </DialogFrame>
  );
}
