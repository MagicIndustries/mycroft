// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { z } from 'zod';
import { fieldsFromSchema } from './fields.js';
import { DecimalField } from '../form/DecimalField.js';

// record-view/issues/04. A decimal is a STRING to the wire — `numeric` exists
// instead of `real` so a money amount keeps its exactness — so the form kit had
// no `type: 'number'` to key off and rendered a plain text box.

afterEach(cleanup);

describe('deriving a decimal field', () => {
  it('reads the generator’s marker and picks the decimal control', () => {
    const [field] = fieldsFromSchema(z.object({ amount: z.string().meta({ format: 'decimal' }) }));
    expect(field!.input).toBe('decimal');
  });

  it('leaves an ordinary string a text field', () => {
    const [field] = fieldsFromSchema(z.object({ title: z.string() }));
    expect(field!.input).toBe('text');
  });

  it('marks a nullable decimal too, and keeps it nullable', () => {
    const [field] = fieldsFromSchema(
      z.object({ amount: z.string().meta({ format: 'decimal' }).nullable() }),
    );
    expect(field!.input).toBe('decimal');
    expect(field!.nullable).toBe(true);
  });
});

describe('DecimalField', () => {
  const setup = (value: string | null = '') => {
    const onChange = vi.fn();
    render(<DecimalField label="Amount" value={value} onChange={onChange} step={0.01} />);
    return { input: screen.getByLabelText('Amount') as HTMLInputElement, onChange };
  };

  // Not type="number": that hands back a coerced value, accepts `1e3`, and on
  // several browsers reports '' for input it considers invalid — losing what
  // was typed, which is the one thing this control exists to protect.
  it('is a text input with a numeric keyboard', () => {
    const { input } = setup();
    expect(input.type).toBe('text');
    expect(input.inputMode).toBe('decimal');
  });

  it('passes the typed characters through unchanged', () => {
    const { input, onChange } = setup();
    fireEvent.change(input, { target: { value: '0.10' } });
    // Not 0.1, and not a number: the trailing zero is the point.
    expect(onChange).toHaveBeenCalledWith('0.10');
  });

  it('refuses a keystroke that would not be a number', () => {
    const { input, onChange } = setup('1.5');
    fireEvent.change(input, { target: { value: '1.5x' } });
    expect(onChange).not.toHaveBeenCalled();
  });

  it('submits null when emptied, not an empty string', () => {
    const { input, onChange } = setup('12');
    fireEvent.change(input, { target: { value: '' } });
    expect(onChange).toHaveBeenCalledWith(null);
  });

  it('steps by the step on arrow keys, at the step’s own precision', () => {
    const { input, onChange } = setup('1');
    fireEvent.keyDown(input, { key: 'ArrowUp' });
    // '1.01', not 1.0099999999999998.
    expect(onChange).toHaveBeenCalledWith('1.01');
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    expect(onChange).toHaveBeenLastCalledWith('0.99');
  });
});
