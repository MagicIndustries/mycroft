// @vitest-environment jsdom
//
// `hideLabel` is invisible to every other check the kit has. A broken
// implementation still renders, still typechecks, and still reads correctly
// to a screen reader — only the visual is wrong. So it gets asserted
// directly, and the assertions are about WHERE the class lands, not merely
// that something changed.
//
// The two mistakes this locks out, both made for real before the prop
// existed (registry .scratch/ui-form-composability/03):
//   1. dropping the <label> and substituting aria-label — the control's
//      accessible name then has two competing sources and nothing visible
//      on focus.
//   2. putting sr-only on an ancestor — for the label-wraps-input fields
//      (Checkbox, Switch's siblings aside) that hides the control itself.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { CheckboxField } from './CheckboxField.js';
import { NumberField } from './NumberField.js';
import { SelectField } from './SelectField.js';
import { SwitchField } from './SwitchField.js';
import { TextField } from './TextField.js';
import { TextareaField } from './TextareaField.js';

// Explicit, not inherited: testing-library only auto-cleans when the host
// app's vitest config enables it. These tests query the document, so two
// mounted copies make every label ambiguous — and this file ships into
// apps whose setup we do not control.
afterEach(cleanup);

const noop = () => {};

/** Fields whose label is a sibling of the control, rendered by Field. */
const chromeFields = [
  [
    'TextField',
    (p: { label: string; hideLabel?: boolean }) => <TextField {...p} value="" onChange={noop} />,
  ],
  [
    'TextareaField',
    (p: { label: string; hideLabel?: boolean }) => (
      <TextareaField {...p} value="" onChange={noop} />
    ),
  ],
  [
    'NumberField',
    (p: { label: string; hideLabel?: boolean }) => (
      <NumberField {...p} value={null} onChange={noop} />
    ),
  ],
  [
    'SelectField',
    (p: { label: string; hideLabel?: boolean }) => (
      <SelectField {...p} value="" onChange={noop} options={['one']} />
    ),
  ],
  [
    'SwitchField',
    (p: { label: string; hideLabel?: boolean }) => (
      <SwitchField {...p} checked={false} onChange={noop} />
    ),
  ],
] as const;

/** Fields whose <label> WRAPS the control — sr-only must go on the text. */
const wrappingFields = [
  [
    'CheckboxField',
    (p: { label: string; hideLabel?: boolean }) => (
      <CheckboxField {...p} checked={false} onChange={noop} />
    ),
  ],
] as const;

const allFields = [...chromeFields, ...wrappingFields];

describe.each(allFields)('%s — the accessible name survives either way', (_name, render_) => {
  it('names the control when the label is drawn', () => {
    render(render_({ label: 'Colour' }));
    expect(screen.getByLabelText('Colour')).toBeTruthy();
  });

  it('still names the control when the label is hidden', () => {
    render(render_({ label: 'Colour', hideLabel: true }));
    expect(screen.getByLabelText('Colour')).toBeTruthy();
  });

  it('renders a real <label> element in both states', () => {
    const { container, rerender } = render(render_({ label: 'Colour' }));
    expect(container.querySelectorAll('label')).toHaveLength(1);
    rerender(render_({ label: 'Colour', hideLabel: true }));
    expect(container.querySelectorAll('label')).toHaveLength(1);
  });

  it('leaves the label untouched when hideLabel is not set', () => {
    const { container } = render(render_({ label: 'Colour' }));
    expect(container.querySelector('.sr-only')).toBeNull();
  });

  it('hides something when hideLabel is set (the no-op guard)', () => {
    const { container } = render(render_({ label: 'Colour', hideLabel: true }));
    expect(container.querySelector('.sr-only')).not.toBeNull();
  });
});

describe.each(chromeFields)('%s — sr-only lands on the label itself', (_name, render_) => {
  it('puts the class on the <label>, not an ancestor', () => {
    const { container } = render(render_({ label: 'Colour', hideLabel: true }));
    const label = container.querySelector('label');
    expect(label?.classList.contains('sr-only')).toBe(true);
  });

  it('does not hide any ancestor of the control', () => {
    render(render_({ label: 'Colour', hideLabel: true }));
    const control = screen.getByLabelText('Colour');
    for (let node = control.parentElement; node; node = node.parentElement) {
      expect(node.classList.contains('sr-only')).toBe(false);
    }
  });
});

describe.each(wrappingFields)(
  '%s — the wrapping label is never the thing hidden',
  (_name, render_) => {
    it('hides the label text, not the <label> that wraps the control', () => {
      const { container } = render(render_({ label: 'Colour', hideLabel: true }));
      const label = container.querySelector('label');
      // sr-only on this <label> would hide the checkbox with it.
      expect(label?.classList.contains('sr-only')).toBe(false);
      expect(label?.querySelector('.sr-only')?.textContent).toContain('Colour');
    });

    it('does not hide any ancestor of the control', () => {
      render(render_({ label: 'Colour', hideLabel: true }));
      const control = screen.getByLabelText('Colour');
      for (let node = control.parentElement; node; node = node.parentElement) {
        expect(node.classList.contains('sr-only')).toBe(false);
      }
    });
  },
);

describe('hideLabel does not leak between siblings', () => {
  it('hides only the field that asked', () => {
    const { container } = render(
      <div>
        <TextField label="Hidden" hideLabel value="" onChange={noop} />
        <TextField label="Shown" value="" onChange={noop} />
      </div>,
    );
    const labels = [...container.querySelectorAll('label')];
    expect(labels).toHaveLength(2);
    const byText = (text: string) => labels.find((l) => l.textContent === text);
    expect(byText('Hidden')?.classList.contains('sr-only')).toBe(true);
    expect(byText('Shown')?.classList.contains('sr-only')).toBe(false);
    expect(screen.getByLabelText('Hidden')).toBeTruthy();
    expect(screen.getByLabelText('Shown')).toBeTruthy();
  });
});
