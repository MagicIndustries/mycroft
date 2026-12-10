// @vitest-environment jsdom
//
// SchemaForm's `afterField` slot: something rendered under a field's control,
// keyed off the field, able to write into it. What callers hold: it lands
// under the right field, it can set that field's value, and a form that
// passes nothing renders exactly what it rendered before the prop existed.
import { z } from 'zod';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { SchemaForm } from './SchemaForm.js';

afterEach(cleanup);

const PostSchema = z.object({ title: z.string(), excerpt: z.string() });

describe('SchemaForm — afterField', () => {
  it('renders under the field it names, and can fill that field', () => {
    render(
      <SchemaForm
        schema={PostSchema}
        onSubmit={() => {}}
        afterField={(field, form) =>
          field.name === 'excerpt' ? (
            <button type="button" onClick={() => form.bind('excerpt').onChange('Suggested')}>
              Use suggestion
            </button>
          ) : null
        }
      />,
    );
    const use = screen.getByRole('button', { name: 'Use suggestion' });
    // In the excerpt field's own cell, not the title's.
    expect(use.parentElement?.textContent).toMatch(/Excerpt/);
    expect(use.parentElement?.textContent).not.toMatch(/Title/);
    fireEvent.click(use);
    expect((screen.getByLabelText(/^Excerpt/) as HTMLTextAreaElement).value).toBe('Suggested');
  });

  it('changes nothing for a form that does not use it', () => {
    const { container: without } = render(<SchemaForm schema={PostSchema} onSubmit={() => {}} />);
    // React's generated ids (`:r4:`) differ between two renders; nothing else may.
    const markup = (html: string) => html.replace(/:r[0-9a-z]+:/g, ':id:');
    const before = markup(without.innerHTML);
    cleanup();
    const { container: withNull } = render(
      <SchemaForm schema={PostSchema} onSubmit={() => {}} afterField={() => null} />,
    );
    expect(markup(withNull.innerHTML)).toBe(before);
  });
});
