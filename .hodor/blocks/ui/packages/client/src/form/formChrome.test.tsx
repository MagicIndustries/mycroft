// @vitest-environment jsdom
//
// HodorForm's chrome is optional, and the parts are reachable on their own.
// Covers registry .scratch/ui-form-composability/01: a form can only be used
// when the form is the whole screen, because the action row is mandatory and
// the <form> takes no id.
//
// The load-bearing case is the composed surface: a form nested in a panel
// whose real Save button is a SIBLING, outside it. Before this, wrapping the
// panel produced two Save buttons, so it stayed a plain <div> with no form
// semantics anywhere.
import type { ComponentProps } from 'react';
import { z } from 'zod';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { FormActions } from './FormActions.js';
import { FormErrorBanner } from './FormErrorBanner.js';
import { HodorForm } from './HodorForm.js';
import { TextField } from './TextField.js';
import { useHodorForm } from './useHodorForm.js';

// Explicit, not inherited: testing-library only auto-cleans when the host
// app's vitest config enables it. These tests query the document, so two
// mounted copies make every label ambiguous — and this file ships into
// apps whose setup we do not control.
afterEach(cleanup);

const schema = z.object({ title: z.string() });

/** A domain error: no field issues, so the banner is the only place it shows. */
const domainError = { body: { error: { message: 'Server said no.' } } };

function Harness({
  serverError,
  onSubmit = () => {},
  ...props
}: {
  serverError?: unknown;
  onSubmit?: (value: { title: string }) => void;
} & Omit<ComponentProps<typeof HodorForm>, 'form' | 'children'>) {
  const form = useHodorForm({
    schema,
    defaults: { title: 'A' },
    onSubmit,
    toast: false,
    ...(serverError !== undefined ? { serverError } : {}),
  });
  return (
    <HodorForm form={form} {...props}>
      <TextField label="Title" {...form.bind('title')} />
    </HodorForm>
  );
}

describe('HodorForm — the action row is a default, not a decree', () => {
  it('renders the action row by default', () => {
    render(<Harness />);
    expect(screen.getByRole('button', { name: 'Save' })).toBeTruthy();
  });

  it('renders no action row at all under hideActions', () => {
    render(<Harness hideActions />);
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('keeps the fields and the form element under hideActions', () => {
    const { container } = render(<Harness hideActions />);
    expect(container.querySelector('form')).not.toBeNull();
    expect(screen.getByLabelText('Title')).toBeTruthy();
  });

  it('still reports a server error under hideActions — a submit driven from elsewhere must not fail silently', () => {
    render(<Harness hideActions serverError={domainError} />);
    expect(screen.getByText('Server said no.')).toBeTruthy();
  });

  it('does not swallow an extras slot that happens to be falsy', () => {
    // The reason hideActions is its own prop rather than actions={false}:
    // actions={cond && <Button/>} is idiomatic and goes false on its own.
    render(<Harness actions={false} />);
    expect(screen.getByRole('button', { name: 'Save' })).toBeTruthy();
  });
});

describe('HodorForm — passthrough', () => {
  it('sets id on the form element, so a button outside can submit it', () => {
    const { container } = render(<Harness id="scoring" />);
    expect(container.querySelector('form')?.id).toBe('scoring');
  });

  it('merges className over the default rather than replacing it', () => {
    const { container } = render(<Harness className="pz-controls" />);
    const form = container.querySelector('form');
    expect(form?.classList.contains('pz-controls')).toBe(true);
    expect(form?.classList.contains('gap-5')).toBe(true);
  });
});

describe('the composed surface — action row outside the form', () => {
  it('submits the form from a FormActions rendered as a sibling', async () => {
    const submitted: Array<{ title: string }> = [];
    function Surface() {
      const form = useHodorForm({
        schema,
        defaults: { title: 'A' },
        onSubmit: (value) => {
          submitted.push(value);
        },
        toast: false,
      });
      return (
        <div>
          <HodorForm form={form} id="scoring" hideActions>
            <TextField label="Title" {...form.bind('title')} />
          </HodorForm>
          <footer>
            <FormActions formId="scoring" submitLabel="Save scores" />
          </footer>
        </div>
      );
    }
    const { container } = render(<Surface />);

    const button = screen.getByRole('button', { name: 'Save scores' });
    // One Save button, and it lives outside the form element.
    expect(screen.getAllByRole('button')).toHaveLength(1);
    expect(container.querySelector('form')?.contains(button)).toBe(false);
    expect(button.getAttribute('form')).toBe('scoring');

    // Clicking the outside button must submit the form it names — that is
    // the whole point of the id/formId pair, so the test exercises the click
    // rather than dispatching submit at the form directly.
    fireEvent.click(button);
    await waitFor(() => expect(submitted).toEqual([{ title: 'A' }]));
  });
});

describe('the parts, on their own', () => {
  it('FormErrorBanner renders nothing when there is no error', () => {
    const { container } = render(<FormErrorBanner />);
    expect(container.firstChild).toBeNull();
  });

  it('FormErrorBanner renders nothing when every issue mapped to a field', () => {
    const fieldError = {
      body: { bodyErrors: { issues: [{ path: ['title'], message: 'Required' }] } },
    };
    const { container } = render(<FormErrorBanner serverError={fieldError} />);
    expect(container.firstChild).toBeNull();
  });

  it('FormActions omits the form attribute when it sits inside the form', () => {
    render(<FormActions />);
    expect(screen.getByRole('button', { name: 'Save' }).hasAttribute('form')).toBe(false);
  });

  it('FormActions reports the in-flight state', () => {
    render(<FormActions submitting />);
    const button = screen.getByRole('button', { name: 'Saving…' });
    expect((button as HTMLButtonElement).disabled).toBe(true);
  });
});
