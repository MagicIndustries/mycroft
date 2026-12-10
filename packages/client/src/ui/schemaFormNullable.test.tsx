// @vitest-environment jsdom
//
// A nullable field the user never touches (registry
// .scratch/ui-nullable-fields/issues/01).
//
// `.nullable()` accepts null and rejects `undefined` — that would be
// `.optional()`. A field absent from the draft submits `undefined`, so a
// form with any untouched nullable field could not be submitted at all:
// every one came back "expected string, received undefined", against boxes
// carrying no required marker. Found by filling in a generated admin form
// in a browser; every unit test in this kit was green at the time.
import { z } from 'zod';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { SchemaForm } from './SchemaForm.js';

afterEach(cleanup);

const ProbeSchema = z.object({
  title: z.string().min(1),
  seenAt: z.coerce.date().nullable(),
  rank: z.number().int().nullable(),
  note: z.string().max(200).nullable(),
});

describe('SchemaForm — untouched nullable fields', () => {
  it('submits null for every nullable field left alone', async () => {
    const onSubmit = vi.fn();
    render(<SchemaForm schema={ProbeSchema} onSubmit={onSubmit} />);

    fireEvent.change(screen.getByLabelText(/^Title/), { target: { value: 'Probe' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await vi.waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0]?.[0]).toEqual({
      title: 'Probe',
      seenAt: null,
      rank: null,
      note: null,
    });
  });

  it("lets a caller's own defaults win over the null seed", async () => {
    const onSubmit = vi.fn();
    const seen = new Date('2026-08-31T00:00:00.000Z');
    render(
      <SchemaForm
        schema={ProbeSchema}
        onSubmit={onSubmit}
        defaultValues={{ title: 'Edit me', seenAt: seen, note: 'kept' }}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await vi.waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0]?.[0]).toMatchObject({
      title: 'Edit me',
      seenAt: seen,
      note: 'kept',
      // Still seeded — the caller said nothing about this one.
      rank: null,
    });
  });

  it('leaves a non-nullable field absent, so the schema reports it as missing', async () => {
    const onSubmit = vi.fn();
    render(<SchemaForm schema={z.object({ title: z.string().min(1) })} onSubmit={onSubmit} />);
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    // Nothing is invented for a required field: the form does not submit.
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
