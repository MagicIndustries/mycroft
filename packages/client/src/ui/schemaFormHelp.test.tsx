// @vitest-environment jsdom
//
// SchemaForm's `help` prop (registry .scratch/ui-schemaform-help/spec.md).
//
// The per-field-kind coverage lives in renderSchemaField.test.tsx, which is
// where the dispatch is and where a chrome prop actually gets lost. What is
// asserted HERE is the contract callers hold: the map keys to the right
// field, and a form that says nothing about help renders exactly what it
// rendered before the prop existed. The second half is the one existing call
// sites depend on, and the one a careless `help ?? ''` would break while every
// other test stayed green.
import { z } from 'zod';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { SchemaForm } from './SchemaForm.js';

afterEach(cleanup);

const PostSchema = z.object({
  title: z.string(),
  slug: z.string(),
  live: z.boolean(),
});

describe('SchemaForm — help', () => {
  it('puts each entry on its own field, and nothing on the others', () => {
    render(
      <SchemaForm
        schema={PostSchema}
        onSubmit={() => {}}
        help={{ title: 'Shown in the post list.', live: 'Visible to readers immediately.' }}
      />,
    );

    // On the right controls, and reachable the way assistive tech reaches it.
    // Regex, not exact: a required field's label renders "Title *", with the
    // marker inside the <label> element.
    for (const [label, text] of [
      [/^Title/, 'Shown in the post list.'],
      [/^Live/, 'Visible to readers immediately.'],
    ] as const) {
      const describedBy = screen.getByLabelText(label).getAttribute('aria-describedby');
      expect(document.getElementById(describedBy as string)?.textContent).toBe(text);
    }

    // Slug got no entry, so it has no help to be described by.
    expect(screen.getByLabelText(/^Slug/).getAttribute('aria-describedby')).toBeNull();
  });

  it('renders no help chrome at all when the prop is omitted', () => {
    const { container } = render(<SchemaForm schema={PostSchema} onSubmit={() => {}} />);
    expect(container.querySelectorAll('p').length).toBe(0);
    for (const label of [/^Title/, /^Slug/, /^Live/]) {
      expect(screen.getByLabelText(label).getAttribute('aria-describedby')).toBeNull();
    }
  });

  it('ignores an entry for a field the form does not render', () => {
    // A stale key — a field since removed from the schema, or omitted — is
    // not an error: the form renders as if it were not there.
    render(
      <SchemaForm
        schema={PostSchema}
        onSubmit={() => {}}
        omit={['live']}
        help={{ live: 'Visible to readers immediately.' }}
      />,
    );
    expect(screen.queryByText('Visible to readers immediately.')).toBeNull();
  });
});
