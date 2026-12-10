// @vitest-environment jsdom
//
// `subLabel` (registry .scratch/ui-form-composability/04).
//
// The ticket was filed as a PLACEMENT problem — help renders below the
// control and an app needed it under the label — but the fix is semantic.
// `help` is wired through aria-describedby and announced after the control,
// which is right for a hint and wrong for text that says WHICH field this is.
// A scoring row reading "Casual — plays with Vulcan, tinkers" is naming the
// row; announced last, detached from the label, it is nearly useless.
//
// So these tests are mostly about the accessible NAME, which is the thing a
// `helpPlacement` prop would have left untouched while looking like a fix.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { TextField } from './TextField.js';
import { SelectField } from './SelectField.js';
import { CheckboxField } from './CheckboxField.js';
import { SwitchField } from './SwitchField.js';
import { SliderField } from './SliderField.js';

afterEach(cleanup);

describe('subLabel — what it means', () => {
  it('is part of the accessible name, not a description', () => {
    render(
      <TextField
        label="Casual"
        subLabel="plays with Vulcan, tinkers"
        value=""
        onChange={() => {}}
        onBlur={() => {}}
        error={undefined}
      />,
    );
    // One control, named by label AND subLabel together.
    const control = screen.getByRole('textbox', { name: /Casual plays with Vulcan, tinkers/ });
    // And NOT described by it — that is what `help` is for.
    expect(control.getAttribute('aria-describedby')).toBeNull();
  });

  it('sits alongside help without becoming it', () => {
    render(
      <TextField
        label="Slug"
        subLabel="the URL segment"
        help="Lowercase, no spaces."
        value=""
        onChange={() => {}}
        onBlur={() => {}}
        error={undefined}
      />,
    );
    const control = screen.getByRole('textbox', { name: /Slug the URL segment/ });
    const describedBy = control.getAttribute('aria-describedby') ?? '';
    expect(document.getElementById(describedBy)?.textContent).toBe('Lowercase, no spaces.');
  });

  it('survives hideLabel, because hiding the label hides drawing, not naming', () => {
    render(
      <TextField
        label="Casual"
        subLabel="plays with Vulcan"
        hideLabel
        value=""
        onChange={() => {}}
        onBlur={() => {}}
        error={undefined}
      />,
    );
    expect(screen.getByRole('textbox', { name: /Casual plays with Vulcan/ })).toBeTruthy();
  });

  it('puts a real space between label and subLabel, not just a margin', () => {
    // The mechanism, asserted at DOM level because jsdom cannot see the bug:
    // its accname helper inserts a space regardless, while Chromium
    // concatenates element children as-is. Measured there as
    // "Slugthe URL segment" before this was fixed.
    render(
      <TextField
        label="Slug"
        subLabel="the URL segment"
        value=""
        onChange={() => {}}
        onBlur={() => {}}
        error={undefined}
      />,
    );
    expect(document.querySelector('label')?.textContent).toBe('Slug the URL segment');
  });

  it('renders nothing when absent', () => {
    const { container } = render(
      <TextField label="Plain" value="" onChange={() => {}} onBlur={() => {}} error={undefined} />,
    );
    expect(container.querySelector('label')?.textContent).toBe('Plain');
  });
});

describe('subLabel — every field forwards it', () => {
  // The forwarding is invisible to the compiler: a field can accept the prop,
  // typecheck, render, and silently drop it. check-field-chrome.mjs guards the
  // source shape; these guard the behaviour for the fields that hand-roll
  // their own chrome rather than composing Field.
  it('SelectField', () => {
    render(
      <SelectField
        label="Status"
        subLabel="publishing state"
        options={['draft']}
        value="draft"
        onChange={() => {}}
        error={undefined}
      />,
    );
    expect(screen.getByRole('combobox', { name: /Status publishing state/ })).toBeTruthy();
  });

  it('SliderField — the field that filed the ticket', () => {
    render(
      <SliderField
        label="Casual"
        subLabel="plays with Vulcan, tinkers"
        value={3}
        onChange={() => {}}
        min={0}
        max={5}
        error={undefined}
      />,
    );
    expect(screen.getByText('plays with Vulcan, tinkers')).toBeTruthy();
  });

  it('CheckboxField, which wraps its input in the label', () => {
    render(
      <CheckboxField
        label="Notify me"
        subLabel="on every publish"
        checked={false}
        onChange={() => {}}
        error={undefined}
      />,
    );
    expect(screen.getByRole('checkbox', { name: /Notify me on every publish/ })).toBeTruthy();
  });

  it('SwitchField, which is hand-rolled', () => {
    render(
      <SwitchField
        label="Live"
        subLabel="visible to readers"
        checked={false}
        onChange={() => {}}
        error={undefined}
      />,
    );
    expect(screen.getByRole('switch', { name: /Live visible to readers/ })).toBeTruthy();
  });
});

describe('help stays a description, in the two fields that once folded it into the name', () => {
  // SwitchField was fixed in 0.31.0; CheckboxField had the identical defect
  // and is fixed here. A hint inside the label is read as part of the control's
  // name — "Notify me Sends an email each time" as one string — which is the
  // opposite of what a hint is for.
  it('CheckboxField describes rather than names', () => {
    render(
      <CheckboxField
        label="Notify me"
        help="Sends an email each time."
        checked={false}
        onChange={() => {}}
        error={undefined}
      />,
    );
    const control = screen.getByRole('checkbox', { name: 'Notify me' });
    const describedBy = control.getAttribute('aria-describedby') ?? '';
    expect(document.getElementById(describedBy)?.textContent).toBe('Sends an email each time.');
  });

  it('SwitchField describes rather than names', () => {
    render(
      <SwitchField
        label="Live"
        help="Visible to readers immediately."
        checked={false}
        onChange={() => {}}
        error={undefined}
      />,
    );
    const control = screen.getByRole('switch', { name: 'Live' });
    const describedBy = control.getAttribute('aria-describedby') ?? '';
    expect(document.getElementById(describedBy)?.textContent).toBe(
      'Visible to readers immediately.',
    );
  });
});
