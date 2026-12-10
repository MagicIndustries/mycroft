// @vitest-environment jsdom
//
// ScopedSearchField (registry .scratch/ui-scoped-search-field/01), upstreamed
// from emagineer-core's prototype.
//
// The point of the field is that two values are ONE control, so what is worth
// asserting is the things that would quietly stop being true if someone
// simplified it back into two adjacent fields: both halves are inside one
// Field chrome (one label, one error, one help), the selector carries a name
// of its own, and the joined border is drawn by exactly one shared edge
// whichever end the selector sits at.
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { ScopedSearchField } from './ScopedSearchField.js';

afterEach(cleanup);

const scopes = ['LDraw', 'BrickLink', 'Rebrickable'];

function Harness(props: { scopePosition?: 'start' | 'end' }) {
  const [value, setValue] = useState('134');
  const [scope, setScope] = useState('LDraw');
  return (
    <ScopedSearchField
      label="Find a part"
      value={value}
      onChange={setValue}
      scope={scope}
      onScopeChange={setScope}
      scopes={scopes}
      error={undefined}
      {...props}
    />
  );
}

describe('ScopedSearchField', () => {
  it('renders both halves, holding their own values', () => {
    render(<Harness />);
    expect((screen.getByLabelText('Find a part') as HTMLInputElement).value).toBe('134');
    expect((screen.getByLabelText('Search scope') as HTMLSelectElement).value).toBe('LDraw');
  });

  it('emits each half independently', () => {
    const onChange = vi.fn();
    const onScopeChange = vi.fn();
    render(
      <ScopedSearchField
        label="Find a part"
        value="134"
        onChange={onChange}
        scope="LDraw"
        onScopeChange={onScopeChange}
        scopes={scopes}
        error={undefined}
      />,
    );
    fireEvent.change(screen.getByLabelText('Find a part'), { target: { value: '3001' } });
    expect(onChange).toHaveBeenCalledWith('3001');
    fireEvent.change(screen.getByLabelText('Search scope'), { target: { value: 'BrickLink' } });
    expect(onScopeChange).toHaveBeenCalledWith('BrickLink');
    // Changing one must not touch the other — they are linked, not merged.
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('names the selector separately from the pair', () => {
    // Without this the selector is unnamed on its own, and "LDraw" with no
    // indication of what LDraw qualifies is not much of a name.
    render(<Harness />);
    expect(screen.getByLabelText('Search scope')).toBeTruthy();
    expect(screen.getByLabelText('Find a part').tagName).toBe('INPUT');
  });

  it('is one field: one label, one error, one help for both halves', () => {
    const { container } = render(
      <ScopedSearchField
        label="Find a part"
        help="Codes mean different things per catalogue."
        error="No such part."
        value=""
        onChange={() => {}}
        scope="LDraw"
        onScopeChange={() => {}}
        scopes={scopes}
      />,
    );
    expect(container.querySelectorAll('label[for]')).toHaveLength(1);
    expect(screen.getAllByText('No such part.')).toHaveLength(1);
    expect(screen.getAllByText('Codes mean different things per catalogue.')).toHaveLength(1);
    // The error marks BOTH halves invalid, since the value they form is what
    // failed — not one of them.
    expect(screen.getByLabelText('Find a part').getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByLabelText('Search scope').getAttribute('aria-invalid')).toBe('true');
  });

  it('collapses exactly one border, at whichever end the selector sits', () => {
    // The joined edge is the whole visual argument for this being one control
    // rather than two filters that happen to be adjacent. Two `-ml-px`, or
    // none, and it stops reading as one thing.
    const { container, rerender } = render(<Harness />);
    const collapsed = () => container.querySelectorAll('.-ml-px');
    expect(collapsed()).toHaveLength(1);
    expect(screen.getByLabelText('Find a part').className).toContain('rounded-r-none');

    rerender(<Harness scopePosition="start" />);
    expect(collapsed()).toHaveLength(1);
    expect(screen.getByLabelText('Find a part').className).toContain('rounded-l-none');
  });

  it('disables both halves together', () => {
    render(
      <ScopedSearchField
        label="Find a part"
        value=""
        onChange={() => {}}
        scope="LDraw"
        onScopeChange={() => {}}
        scopes={scopes}
        disabled
        error={undefined}
      />,
    );
    expect((screen.getByLabelText('Find a part') as HTMLInputElement).disabled).toBe(true);
    expect((screen.getByLabelText('Search scope') as HTMLSelectElement).disabled).toBe(true);
  });
});
