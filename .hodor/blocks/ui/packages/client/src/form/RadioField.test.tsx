// @vitest-environment jsdom
//
// RadioField (registry .scratch/ui-radio-field/01). The field exists because
// the kit had twenty fields and no radio group, which made this the one
// common control an app could not build without either changing the
// interaction (a dropdown hides the choices) or suppressing the forms lint to
// hand-roll `<input type="radio">`.
//
// What is worth asserting here is mostly the GROUP semantics, since that is
// what distinguishes this from "some checkboxes": exactly one selected, one
// shared name, and a group that carries an accessible name of its own — the
// rest of the kit's fields are single controls and get that from Field.
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { RadioField } from './RadioField.js';

afterEach(cleanup);

const options = [
  { value: 'jira', label: 'Jira' },
  { value: 'clickup', label: 'ClickUp' },
  { value: 'both', label: 'Both' },
];

describe('RadioField', () => {
  it('renders one radio per option, with the bound one checked', () => {
    render(
      <RadioField
        label="Target"
        options={options}
        value="clickup"
        onChange={() => {}}
        error={undefined}
      />,
    );
    const radios = screen.getAllByRole('radio') as HTMLInputElement[];
    expect(radios).toHaveLength(3);
    expect(radios.filter((r) => r.checked).map((r) => r.value)).toEqual(['clickup']);
  });

  it('normalises bare strings the way SelectField does', () => {
    render(
      <RadioField
        label="Plan"
        options={['solo', 'team']}
        value="solo"
        onChange={() => {}}
        error={undefined}
      />,
    );
    expect(screen.getByLabelText('solo')).toBeTruthy();
    expect(screen.getByLabelText('team')).toBeTruthy();
  });

  it('emits the chosen value', () => {
    const onChange = vi.fn();
    render(
      <RadioField
        label="Target"
        options={options}
        value="jira"
        onChange={onChange}
        error={undefined}
      />,
    );
    fireEvent.click(screen.getByLabelText('Both'));
    expect(onChange).toHaveBeenCalledWith('both');
  });

  it('keeps exactly one selected — the browser enforces it through the shared name', () => {
    function Harness() {
      const [value, setValue] = useState('jira');
      return (
        <RadioField
          label="Target"
          options={options}
          value={value}
          onChange={setValue}
          error={undefined}
        />
      );
    }
    render(<Harness />);
    const radios = () => screen.getAllByRole('radio') as HTMLInputElement[];
    const names = new Set(radios().map((r) => r.name));
    expect(names.size).toBe(1);

    fireEvent.click(screen.getByLabelText('ClickUp'));
    expect(
      radios()
        .filter((r) => r.checked)
        .map((r) => r.value),
    ).toEqual(['clickup']);
    fireEvent.click(screen.getByLabelText('Both'));
    expect(
      radios()
        .filter((r) => r.checked)
        .map((r) => r.value),
    ).toEqual(['both']);
  });

  it('is a radiogroup named by its label, and stays named when the label is hidden', () => {
    const { rerender } = render(
      <RadioField
        label="Target"
        options={options}
        value="jira"
        onChange={() => {}}
        error={undefined}
      />,
    );
    expect(screen.getByRole('radiogroup', { name: 'Target' })).toBeTruthy();

    // hideLabel stops the label being DRAWN; it must not leave the group
    // unnamed, which is the whole point of the chrome contract's wording.
    rerender(
      <RadioField
        label="Target"
        hideLabel
        options={options}
        value="jira"
        onChange={() => {}}
        error={undefined}
      />,
    );
    expect(screen.getByRole('radiogroup', { name: 'Target' })).toBeTruthy();
  });

  it("points the field's own label at the first radio, so clicking it lands somewhere", () => {
    render(
      <RadioField
        label="Target"
        options={options}
        value="jira"
        onChange={() => {}}
        error={undefined}
      />,
    );
    const fieldLabel = document.querySelector('label[for]') as HTMLLabelElement;
    expect(fieldLabel.textContent).toContain('Target');
    const target = document.getElementById(fieldLabel.htmlFor) as HTMLInputElement;
    expect(target.type).toBe('radio');
    expect(target.value).toBe('jira');
  });

  it('describes the group by its help and error, and marks it invalid', () => {
    render(
      <RadioField
        label="Target"
        help="Where the epic is created."
        error="Pick one."
        options={options}
        value=""
        onChange={() => {}}
      />,
    );
    const group = screen.getByRole('radiogroup', { name: 'Target' });
    expect(group.getAttribute('aria-invalid')).toBe('true');
    const described = (group.getAttribute('aria-describedby') ?? '')
      .split(' ')
      .map((id) => document.getElementById(id)?.textContent);
    expect(described).toContain('Where the epic is created.');
    expect(described).toContain('Pick one.');
  });

  it('disables every option, not just the group', () => {
    render(
      <RadioField
        label="Target"
        options={options}
        value="jira"
        onChange={() => {}}
        disabled
        error={undefined}
      />,
    );
    for (const radio of screen.getAllByRole('radio') as HTMLInputElement[]) {
      expect(radio.disabled).toBe(true);
    }
  });
});
