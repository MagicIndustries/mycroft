// @vitest-environment jsdom
//
// The styling seam (registry .scratch/ui-field-styling-seam/01). A field that
// accepts `className`/`classNames` and quietly ignores them still renders,
// still typechecks, and looks correct in every story that does not use them —
// so the seam is asserted directly, per field, by WHERE each class lands.
//
// Two properties matter and are easy to get wrong:
//   1. the class lands on the element the slot NAMES, not on an ancestor —
//      the whole reason the wrapper-only shape was rejected is that three of
//      the four call sites that prompted this need the <label>;
//   2. the kit's own classes SURVIVE the merge. A slot that replaces them
//      turns a restyle into a silent loss of the control's look and, for the
//      focus-ring classes, its accessibility.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { CheckboxField } from './CheckboxField.js';
import { ChipsField } from './ChipsField.js';
import { NumberField } from './NumberField.js';
import { SelectField } from './SelectField.js';
import { SliderField } from './SliderField.js';
import { SwitchField } from './SwitchField.js';
import { TextField } from './TextField.js';
import { TextareaField } from './TextareaField.js';

afterEach(cleanup);

const noop = () => {};

/**
 * Per field: how to render it, which element `control` must land on, and one
 * class the kit puts there that must survive the merge.
 */
const fields = [
  {
    name: 'TextField',
    render: (p: object) => <TextField label="Colour" value="" onChange={noop} {...p} />,
    control: 'input',
    kitClass: 'shadow-sm',
  },
  {
    name: 'NumberField',
    render: (p: object) => <NumberField label="Colour" value={null} onChange={noop} {...p} />,
    control: 'input',
    kitClass: 'shadow-sm',
  },
  {
    name: 'TextareaField',
    render: (p: object) => <TextareaField label="Colour" value="" onChange={noop} {...p} />,
    control: 'textarea',
    kitClass: 'shadow-sm',
  },
  {
    name: 'SelectField',
    render: (p: object) => (
      <SelectField label="Colour" value="" onChange={noop} options={['red']} {...p} />
    ),
    control: 'select',
    kitClass: 'shadow-sm',
  },
  {
    name: 'ChipsField',
    render: (p: object) => <ChipsField label="Colour" value={[]} onChange={noop} {...p} />,
    control: 'div',
    kitClass: 'flex-wrap',
  },
  {
    name: 'SliderField',
    render: (p: object) => (
      <SliderField label="Colour" min={0} max={10} value={5} onChange={noop} {...p} />
    ),
    control: 'div',
    kitClass: 'items-center',
  },
  {
    name: 'CheckboxField',
    render: (p: object) => <CheckboxField label="Colour" checked={false} onChange={noop} {...p} />,
    control: 'input',
    kitClass: 'accent-[var(--primary)]',
  },
  {
    name: 'SwitchField',
    render: (p: object) => <SwitchField label="Colour" checked={false} onChange={noop} {...p} />,
    control: 'button',
    kitClass: 'rounded-full',
  },
] as const;

describe.each(fields)('$name — className', ({ render: render_ }) => {
  it('lands on the outermost element', () => {
    const { container } = render(render_({ className: 'probe-root' }));
    expect(container.firstElementChild?.classList.contains('probe-root')).toBe(true);
  });

  it('does not replace the kit classes on that element', () => {
    const { container } = render(render_({ className: 'probe-root' }));
    const root = container.firstElementChild as HTMLElement;
    expect(root.className.split(/\s+/).length).toBeGreaterThan(1);
  });

  it('is absent when not passed', () => {
    const { container } = render(render_({}));
    expect(container.querySelector('.probe-root')).toBeNull();
  });
});

describe.each(fields)('$name — classNames.control', ({ render: render_, control, kitClass }) => {
  it(`lands on the <${control}>`, () => {
    const { container } = render(render_({ classNames: { control: 'probe-control' } }));
    const hit = container.querySelector('.probe-control');
    expect(hit).not.toBeNull();
    expect(hit?.tagName.toLowerCase()).toBe(control);
  });

  it('merges with the kit look rather than replacing it', () => {
    const { container } = render(render_({ classNames: { control: 'probe-control' } }));
    const hit = container.querySelector('.probe-control') as HTMLElement;
    expect(hit.classList.contains(kitClass)).toBe(true);
  });
});

describe.each(fields)('$name — classNames.label', ({ render: render_ }) => {
  it('lands on the <label>, not an ancestor', () => {
    const { container } = render(render_({ classNames: { label: 'probe-label' } }));
    const hit = container.querySelector('.probe-label');
    expect(hit?.tagName.toLowerCase()).toBe('label');
  });
});

describe.each(fields)('$name — classNames.help and .error', ({ render: render_ }) => {
  it('help lands on the help line', () => {
    const { container } = render(
      render_({ help: 'Some help', classNames: { help: 'probe-help' } }),
    );
    const hit = container.querySelector('.probe-help');
    expect(hit?.textContent).toBe('Some help');
  });

  it('error lands on the error line', () => {
    const { container } = render(
      render_({ error: 'Went wrong', classNames: { error: 'probe-error' } }),
    );
    const hit = container.querySelector('.probe-error');
    expect(hit?.textContent).toBe('Went wrong');
  });
});

describe('slots do not leak between siblings', () => {
  it('styles only the field that asked', () => {
    const { container } = render(
      <div>
        <TextField
          label="Styled"
          value=""
          onChange={noop}
          classNames={{ control: 'probe-control' }}
        />
        <TextField label="Plain" value="" onChange={noop} />
      </div>,
    );
    expect(container.querySelectorAll('.probe-control')).toHaveLength(1);
    const inputs = [...container.querySelectorAll('input')];
    expect(inputs).toHaveLength(2);
    expect(inputs[1]?.classList.contains('probe-control')).toBe(false);
  });
});

describe('the ok slot', () => {
  it('lands on the positive-feedback line', () => {
    const { container } = render(
      <TextField
        label="Slug"
        value=""
        onChange={noop}
        ok="available"
        classNames={{ ok: 'probe-ok' }}
      />,
    );
    expect(container.querySelector('.probe-ok')?.textContent).toBe('available');
  });
});
