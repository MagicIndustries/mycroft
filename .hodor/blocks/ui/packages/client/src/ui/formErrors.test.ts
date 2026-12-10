import { describe, expect, it } from 'vitest';
import { errorSummary, fieldErrors } from './formErrors.js';

const reject = {
  body: {
    bodyErrors: {
      issues: [
        { path: ['slug'], message: 'Too small: expected string to have >=1 characters' },
        { path: ['excerpt'], message: 'Too small' },
        { path: ['slug'], message: 'second issue ignored' },
      ],
    },
  },
};

describe('form errors', () => {
  it('maps zod issues to field → first message', () => {
    expect(fieldErrors(reject)).toEqual({
      slug: 'Too small: expected string to have >=1 characters',
      excerpt: 'Too small',
    });
  });

  it('summarizes: domain message wins, else field rollcall, else generic', () => {
    expect(errorSummary({ body: { error: { message: "role 'x' already exists" } } })).toBe(
      "role 'x' already exists",
    );
    expect(errorSummary(reject)).toBe('Check the highlighted fields.');
    expect(errorSummary(new Error('boom'))).toBe('Save failed.');
  });

  it('is calm about junk', () => {
    expect(fieldErrors(null)).toEqual({});
    expect(fieldErrors(undefined)).toEqual({});
    expect(fieldErrors('nope')).toEqual({});
  });
});
