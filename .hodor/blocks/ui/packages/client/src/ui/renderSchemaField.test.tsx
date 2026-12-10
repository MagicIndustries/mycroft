// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach } from 'vitest';
import type { Field } from './fields.js';
import { renderSchemaField } from './renderSchemaField.js';
import type { HodorFormApi } from '../form/useHodorForm.js';

afterEach(cleanup);

const switchField: Field = { name: 'noindex', label: 'Noindex', input: 'switch', required: false };

// A minimal HodorFormApi stand-in — renderSchemaField only ever reads
// bind()/value()/check() off the form it's given, never its own internals.
function fakeForm(
  value: unknown,
  { error, onChange }: { error?: string; onChange?: (value: unknown) => void } = {},
): HodorFormApi<Record<string, unknown>> {
  return {
    bind: () => ({ value, onChange: onChange ?? (() => {}), onBlur: () => {}, error }),
    value: () => undefined,
    check: () => ({ status: 'idle' }),
    submit: () => {},
    submitting: false,
    isDirty: false,
    serverError: undefined,
  } as any;
}

describe('renderSchemaField — switch (boolean) fields', () => {
  it('renders a real role=switch control reflecting the bound value, not a checkbox', () => {
    render(renderSchemaField(switchField, fakeForm(true)));
    const control = screen.getByRole('switch');
    expect(control.getAttribute('aria-checked')).toBe('true');
    expect(screen.queryByRole('checkbox')).toBeNull();
  });

  it('shows unchecked (false), not a broken control, when the bound value is null/undefined', () => {
    render(renderSchemaField(switchField, fakeForm(undefined)));
    expect(screen.getByRole('switch').getAttribute('aria-checked')).toBe('false');
  });

  it('toggles via onChange when clicked', () => {
    const onChange = vi.fn();
    render(renderSchemaField(switchField, fakeForm(false, { onChange })));
    fireEvent.click(screen.getByRole('switch'));
    expect(onChange).toHaveBeenCalledWith(true);
  });

  it('surfaces a field error the same way other field kinds do', () => {
    render(renderSchemaField(switchField, fakeForm(false, { error: 'Required' })));
    expect(screen.getByText('Required')).toBeTruthy();
    expect(screen.getByRole('switch').getAttribute('aria-invalid')).toBe('true');
  });

  // Regression: the thumb was missing an explicit `left-0.5`, so the
  // browser's absolute-positioning fallback placed it flush against the
  // TRACK'S RIGHT EDGE even at rest — `translate-x-4` (checked) then slid
  // it straight out past the track entirely instead of across it. `left-0.5`
  // is the anchor `translate-x-4` slides FROM; without it there's nothing
  // for the checked-state slide distance to be relative to.
  it("anchors the thumb's rest position with an explicit left-0.5, not just top-0.5", () => {
    render(renderSchemaField(switchField, fakeForm(false)));
    const thumb = screen.getByRole('switch').querySelector('span');
    expect(thumb?.className).toContain('left-0.5');
    expect(thumb?.className).toContain('top-0.5');
    expect(thumb?.className).toContain('translate-x-0');
  });

  // Regression: bg-background sits too close to bg-field-border in the
  // dark theme (both very dark) for the thumb to read against the
  // unchecked track at all — bg-foreground contrasts with both track
  // colors (bg-field-border unchecked, bg-primary checked) in both themes.
  it('colors the thumb with a token that contrasts against both track states, not bg-background', () => {
    render(renderSchemaField(switchField, fakeForm(false)));
    const thumb = screen.getByRole('switch').querySelector('span');
    expect(thumb?.className).toContain('bg-foreground');
    expect(thumb?.className).not.toContain('bg-background');
  });

  // Regression: the label used text-field-fg (the INPUT-value token, near-
  // white in the dark theme) instead of text-field-label — every sibling
  // field's own label (Field.base.tsx's FieldBase) uses text-field-label,
  // so Noindex stood out as far brighter than "Slug"/"Title"/etc. right
  // next to it.
  it("colors the label with text-field-label, matching every other field's own label", () => {
    render(renderSchemaField(switchField, fakeForm(false)));
    const label = screen.getByText('Noindex');
    expect(label.className).toContain('text-field-label');
    expect(label.className).not.toContain('text-field-fg');
  });
});

describe('renderSchemaField — help text', () => {
  // One case per dispatch outcome, because the dispatch is where a chrome prop
  // gets lost. The switch case is the point of the table: that branch used to
  // name its props explicitly, so it silently missed everything added to
  // `common` — reverting it to that shape fails here and nowhere else.
  const plainText: Field = { name: 'title', label: 'Title', input: 'text', required: false };
  const kinds: Array<[string, Field]> = [
    ['slug', { name: 'slug', label: 'Slug', input: 'text', required: false }],
    ['password', { name: 'password', label: 'Password', input: 'text', required: false }],
    ['switch', { name: 'live', label: 'Live', input: 'switch', required: false }],
    [
      'select',
      { name: 'status', label: 'Status', input: 'select', required: false, options: ['draft'] },
    ],
    ['number', { name: 'rank', label: 'Rank', input: 'number', required: false }],
    ['date', { name: 'runAt', label: 'Run at', input: 'date', required: false }],
    ['json', { name: 'meta', label: 'Meta', input: 'json', required: false }],
    ['textarea', { name: 'body', label: 'Body', input: 'text', required: false }],
    ['text', plainText],
  ];

  it.each(kinds)('renders help for a %s field', (_kind, field) => {
    render(renderSchemaField(field, fakeForm(''), { help: 'Only you can see this.' }));
    expect(screen.getByText('Only you can see this.')).toBeTruthy();
  });

  it.each(kinds)('renders no help chrome for a %s field when none is given', (_kind, field) => {
    const { container } = render(renderSchemaField(field, fakeForm('')));
    // The help slot is the only <p> a field renders when there is no error.
    expect(container.querySelectorAll('p').length).toBe(0);
  });

  it('describes the control by its help text, so a screen reader reads it', () => {
    render(renderSchemaField(plainText, fakeForm(''), { help: 'Shown in the post list.' }));
    const control = screen.getByLabelText('Title');
    const describedBy = control.getAttribute('aria-describedby');
    expect(describedBy).toBeTruthy();
    expect(document.getElementById(describedBy as string)?.textContent).toBe(
      'Shown in the post list.',
    );
  });
});

describe('renderSchemaField — nullable fields submit null, not an empty string', () => {
  // A nullable column means NULL. An emptied text box that submits '' writes
  // "set to nothing" into a column whose whole point is "not set" — and the
  // schema accepts it, so nothing downstream ever complains.
  it('sends null when a nullable text field is cleared', () => {
    const onChange = vi.fn();
    const field: Field = {
      name: 'note',
      label: 'Note',
      input: 'text',
      required: false,
      nullable: true,
    };
    render(renderSchemaField(field, fakeForm('hi', { onChange })));
    fireEvent.change(screen.getByLabelText('Note'), { target: { value: '' } });
    expect(onChange).toHaveBeenCalledWith(null);
  });

  it('still sends the string when there is one', () => {
    const onChange = vi.fn();
    const field: Field = {
      name: 'note',
      label: 'Note',
      input: 'text',
      required: false,
      nullable: true,
    };
    render(renderSchemaField(field, fakeForm('', { onChange })));
    fireEvent.change(screen.getByLabelText('Note'), { target: { value: 'x' } });
    expect(onChange).toHaveBeenCalledWith('x');
  });

  // A non-nullable field keeps sending '' so the schema reports the missing
  // value the usual way, rather than a type error about null.
  it('leaves a non-nullable field sending an empty string', () => {
    const onChange = vi.fn();
    const field: Field = { name: 'note', label: 'Note', input: 'text', required: true };
    render(renderSchemaField(field, fakeForm('hi', { onChange })));
    // Regex, not exact text: a required field's label carries its own marker.
    fireEvent.change(screen.getByLabelText(/Note/), { target: { value: '' } });
    expect(onChange).toHaveBeenCalledWith('');
  });
});

describe('renderSchemaField — a nullable select can be un-picked', () => {
  const options = ['draft', 'published'];

  // The placeholder option is disabled by default, which is right for a
  // required field and a trap for a nullable one: choosing a value once was
  // irreversible short of reloading the form.
  it('offers the placeholder as a real choice and sends null for it', () => {
    const onChange = vi.fn();
    const field: Field = {
      name: 'status',
      label: 'Status',
      input: 'select',
      required: false,
      nullable: true,
      options,
    };
    render(renderSchemaField(field, fakeForm('draft', { onChange })));
    const select = screen.getByLabelText('Status') as HTMLSelectElement;
    const placeholder = Array.from(select.options).find((o) => o.value === '');
    expect(placeholder?.disabled).toBe(false);
    fireEvent.change(select, { target: { value: '' } });
    expect(onChange).toHaveBeenCalledWith(null);
  });

  it('keeps the placeholder unselectable on a non-nullable select', () => {
    const field: Field = {
      name: 'status',
      label: 'Status',
      input: 'select',
      required: true,
      options,
    };
    render(renderSchemaField(field, fakeForm('draft')));
    const select = screen.getByLabelText(/Status/) as HTMLSelectElement;
    expect(Array.from(select.options).find((o) => o.value === '')?.disabled).toBe(true);
  });
});
