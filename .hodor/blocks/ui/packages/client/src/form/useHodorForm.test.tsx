// @vitest-environment jsdom
//
// Regression coverage for the "untouched form silently resets to
// defaultValues" data-loss hazard (`hodor` scratch ticket
// forms/05-defaultvalues-reset-hazard.md): @tanstack/react-form re-syncs
// an untouched form's live values whenever `defaultValues` is deep-
// different from last render, and every SchemaForm consumer here
// recomputes `defaults` fresh from query data every render — including
// transiently `undefined` mid-background-refetch. Confirmed live twice
// during page-builder integration testing: real published content wiped
// to an empty document, verified via psql, not a display bug.
import { z } from 'zod';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { pickInitialDefaults, useHodorForm } from './useHodorForm.js';
import { useToastStore } from '../ui/Toasts.js';

describe('pickInitialDefaults', () => {
  it('keeps the frozen value once one has arrived', () => {
    expect(pickInitialDefaults(undefined, { title: 'A' })).toEqual({ title: 'A' });
    expect(pickInitialDefaults({ title: 'A' }, { title: 'B' })).toEqual({ title: 'A' });
    expect(pickInitialDefaults({ title: 'A' }, undefined)).toEqual({ title: 'A' });
  });

  it('stays undefined until a real value has ever arrived', () => {
    expect(pickInitialDefaults(undefined, undefined)).toBeUndefined();
  });
});

const schema = z.object({ title: z.string() });

describe('useHodorForm — defaultValues seeding', () => {
  it("an edited field survives defaultValues changing to a new, different reference (the ticket's own acceptance test)", () => {
    const { result, rerender } = renderHook(
      (defaults: { title: string } | undefined) =>
        useHodorForm({ schema, defaults, onSubmit: () => {} }),
      { initialProps: { title: 'A' } },
    );

    act(() => result.current.bind('title').onChange('edited-by-user'));
    expect(result.current.value('title')).toBe('edited-by-user');

    // A background refetch recomputing `defaults` fresh — new reference,
    // different deep value, same shape a real SchemaForm consumer produces.
    rerender({ title: 'B-from-a-late-refetch' });

    expect(result.current.value('title')).toBe('edited-by-user');
  });

  it('an UNTOUCHED form is not silently wiped when defaultValues transiently becomes undefined mid-refetch', () => {
    const { result, rerender } = renderHook(
      (defaults: { title: string } | undefined) =>
        useHodorForm({ schema, defaults, onSubmit: () => {} }),
      { initialProps: { title: 'real content' } as { title: string } | undefined },
    );

    expect(result.current.value('title')).toBe('real content');

    // React Query's own transient "undefined mid-background-refetch" state
    // — the exact trigger confirmed in the live bug.
    rerender(undefined);
    expect(result.current.value('title')).toBe('real content');

    // The refetch resolves; nothing should have been lost in between.
    rerender({ title: 'real content' });
    expect(result.current.value('title')).toBe('real content');
  });
});

// ---------------------------------------------------------------------------
// Automatic submit feedback. Every hodor form is a HodorForm and every
// generated screen is a SchemaForm over this hook, so these toasts are what
// make "you always find out whether your save worked" true by construction.

const required = z.object({ title: z.string().min(1) });

const flush = () => act(async () => {});

const submitOf = (form: { submit: (e?: { preventDefault?: () => void }) => void }) => form.submit;

describe('useHodorForm — submit toasts', () => {
  beforeEach(() => {
    useToastStore.setState({ toasts: [] });
    // A hook test has no <Toasts /> mounted, so every submit here trips the
    // "nobody will see this" warning by design. Silence it so the assertions
    // aren't buried — a component test that wants the real thing should
    // render a stack, and a form test that doesn't care can pass
    // `toast: false` (see the ui block README).
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterEach(() => vi.restoreAllMocks());

  const messages = () => useToastStore.getState().toasts.map((t) => `${t.type}:${t.message}`);

  it('toasts success naming the entity', async () => {
    const { result } = renderHook(() =>
      useHodorForm({ schema, defaults: { title: 'A' }, entity: 'User', onSubmit: () => {} }),
    );
    await act(async () => submitOf(result.current)());
    await flush();
    expect(messages()).toEqual(['success:User saved']);
  });

  it('falls back to a generic message with no entity', async () => {
    const { result } = renderHook(() =>
      useHodorForm({ schema, defaults: { title: 'A' }, onSubmit: () => {} }),
    );
    await act(async () => submitOf(result.current)());
    await flush();
    expect(messages()).toEqual(['success:Saved']);
  });

  it('toasts the server message when onSubmit throws', async () => {
    const { result } = renderHook(() =>
      useHodorForm({
        schema,
        defaults: { title: 'A' },
        entity: 'User',
        onSubmit: () => {
          throw { body: { error: { message: 'Email already taken' } } };
        },
      }),
    );
    await act(async () => submitOf(result.current)());
    await flush();
    expect(messages()).toEqual(['error:Email already taken']);
  });

  it('falls back to "Couldn\'t save <entity>" when the error carries no message', async () => {
    const { result } = renderHook(() =>
      useHodorForm({
        schema,
        defaults: { title: 'A' },
        entity: 'User',
        onSubmit: () => {
          throw new Error('boom');
        },
      }),
    );
    await act(async () => submitOf(result.current)());
    await flush();
    expect(messages()).toEqual(["error:Couldn't save user"]);
  });

  it('toasts once when a failure arrives BOTH by throw and via serverError', async () => {
    // The mutateAsync path: react-query rethrows the same instance it then
    // hands back as `mutation.error`. Two arrivals, one message.
    const failure = { body: { error: { message: 'Email already taken' } } };
    const { result, rerender } = renderHook(
      (serverError: unknown) =>
        useHodorForm({
          schema,
          defaults: { title: 'A' },
          onSubmit: () => {
            throw failure;
          },
          ...(serverError !== undefined ? { serverError } : {}),
        }),
      { initialProps: undefined as unknown },
    );
    await act(async () => submitOf(result.current)());
    await flush();
    rerender(failure);
    await flush();
    expect(messages()).toEqual(['error:Email already taken']);
  });

  it('toasts a failure that only ever arrives via serverError (the `mutate` path)', async () => {
    const { rerender } = renderHook(
      (serverError: unknown) =>
        useHodorForm({
          schema,
          defaults: { title: 'A' },
          onSubmit: () => {},
          ...(serverError !== undefined ? { serverError } : {}),
        }),
      { initialProps: undefined as unknown },
    );
    rerender({ body: { error: { message: 'Slug already exists' } } });
    await flush();
    expect(messages()).toEqual(['error:Slug already exists']);
  });

  it('toasts once when a submit is blocked by validation', async () => {
    const onSubmit = vi.fn();
    const { result } = renderHook(() =>
      useHodorForm({ schema: required, defaults: { title: '' }, entity: 'User', onSubmit }),
    );
    await act(async () => submitOf(result.current)());
    await flush();
    // One generic message, not one per bad field — and the handler never ran.
    expect(onSubmit).not.toHaveBeenCalled();
    expect(messages()).toEqual(['error:Please fix the highlighted fields']);
  });

  it('says nothing at all when toasts are turned off', async () => {
    const { result } = renderHook(() =>
      useHodorForm({
        schema,
        defaults: { title: 'A' },
        entity: 'User',
        toast: false,
        onSubmit: () => {},
      }),
    );
    await act(async () => submitOf(result.current)());
    await flush();
    expect(messages()).toEqual([]);
  });

  it('stays quiet on validation failure too when turned off', async () => {
    const { result } = renderHook(() =>
      useHodorForm({
        schema: required,
        defaults: { title: '' },
        toast: false,
        onSubmit: () => {},
      }),
    );
    await act(async () => submitOf(result.current)());
    await flush();
    expect(messages()).toEqual([]);
  });
});
