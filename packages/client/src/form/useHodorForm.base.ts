// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { useEffect, useMemo, useRef, useState } from 'react';
import { useForm, useStore } from '@tanstack/react-form';
import type { z } from 'zod';
import { fieldErrors } from '../ui/formErrors.js';
import { useNotification, serverMessage } from '../ui/Toasts.js';
import type { SlugCheckState } from './SlugField.js';
import { fieldErrorFor, firstError } from './formEngine.js';

/**
 * The form engine (docs: forms). Every form is a HodorForm; every input
 * inside it is a hodor field bound with `form.bind('name')`. The engine
 * owns: zod validation (blur + submit, never first-keystroke), submission,
 * server field-error merging (cleared per field as the user re-edits),
 * dirty state, and debounced live checks (slug uniqueness et al.).
 */

export interface CheckResult {
  ok: boolean;
  message?: string;
}

export interface HodorFormOptions<T extends Record<string, unknown>> {
  /** The zod schema — the single source of truth for validity. */
  schema: z.ZodType<T>;
  defaults?: Partial<T>;
  /** Called with the PARSED value; throw (or reject) to keep the form open. */
  onSubmit: (value: T) => void | Promise<void>;
  /** The failed mutation's error — zod issues land under their fields. */
  serverError?: unknown;
  /** Debounced async validators, e.g. slug uniqueness via a checks route. */
  checks?: Partial<Record<string, (value: unknown) => Promise<CheckResult>>>;
  /** Debounce for checks, ms. */
  checkDelay?: number;
  /**
   * The noun this form edits, for the automatic toasts: 'User' gives
   * "User saved" / "Couldn't save user". Omit for a generic "Saved".
   * Generated screens pass their model name.
   */
  entity?: string;
  /**
   * Automatic submit feedback. On by default — a save that appears to do
   * nothing is the failure mode this exists to remove, so a form opts OUT
   * rather than in.
   *
   * Turn it off for a form that reports its own outcome another way (a
   * confirmation screen, an inline autosave where a toast per save is
   * noise, or a wizard step that isn't really "saved" yet).
   */
  toast?: boolean;
}

/** Shown when a submit is blocked by validation rather than by the server. */
const VALIDATION_MESSAGE = 'Please fix the highlighted fields';

export interface FieldBinding<Value> {
  value: Value;
  onChange: (value: Value) => void;
  onBlur: () => void;
  error: string | undefined;
}

/**
 * Freezes the seed at its first defined value, ignoring every later call —
 * a caller re-rendering with a NEW `incoming` (a fresh object from a
 * background refetch, or transiently `undefined` mid-refetch) must never
 * un-freeze an already-seeded form. Returns `undefined` until a real value
 * has ever arrived (never synthesizes `{}` itself — see the one call site
 * below for why that distinction matters). See useHodorFormBase's own
 * comment for why this exists — a real data-loss bug, not a defensive
 * nicety.
 */
export function pickInitialDefaults<T>(
  current: T | undefined,
  incoming: T | undefined,
): T | undefined {
  return current ?? incoming;
}

export function useHodorFormBase<T extends Record<string, unknown>>(options: HodorFormOptions<T>) {
  // @tanstack/react-form re-syncs an untouched form's live values to
  // `defaultValues` on every render where it's deep-different from last
  // render (FormApi#update, gated on `!state.isTouched`). A field the user
  // hasn't yet edited (e.g. Puck's canvas has no native blur — see
  // page-builder's own PageBuilderField.tsx) leaves the WHOLE form eligible
  // for this indefinitely, and callers here routinely recompute `defaults`
  // fresh every render from query data — including transiently `undefined`
  // mid-background-refetch, which silently wiped real content twice during
  // page-builder's integration testing (confirmed via psql, not a display
  // bug). Freezing the seed at its first defined value removes the whole
  // hazard class rather than patching the one trigger that happened to be
  // observed — a defaultValues prop is a SEED, not a live binding. Only the
  // `?? {}` fallback below (not `pickInitialDefaults` itself) stands in for
  // "no seed yet" — that keeps a still-loading caller's later real value
  // capturable instead of permanently freezing on an empty placeholder.
  const initialDefaults = useRef<T | undefined>(undefined);
  initialDefaults.current = pickInitialDefaults(initialDefaults.current, options.defaults as T);

  // Automatic submit feedback (docs: forms). Every hodor form is a
  // HodorForm and every generated screen is a SchemaForm over this hook, so
  // wiring the toasts here — rather than in each screen — is what makes
  // "you always find out whether your save worked" true by construction
  // instead of by remembering.
  const { addNotification } = useNotification();
  const toastEnabled = options.toast !== false;
  const entity = options.entity;
  const savedMessage = entity ? `${entity} saved` : 'Saved';
  const failedMessage = entity ? `Couldn't save ${entity.toLowerCase()}` : "Couldn't save";

  // A failed submit can surface twice: thrown by `mutateAsync` inside
  // onSubmit, AND handed back through the `serverError` prop (callers using
  // `mutate` only get the latter). react-query hands back the same error
  // instance both times, so identity is enough to toast it exactly once.
  const toastedError = useRef<unknown>(undefined);
  const notifyError = (error: unknown) => {
    if (!toastEnabled || error === undefined || error === null) return;
    if (toastedError.current === error) return;
    toastedError.current = error;
    addNotification({ message: serverMessage(error, failedMessage), type: 'error' });
  };

  // Whether the submit handler actually ran. handleSubmit() resolves either
  // way, so this is how a validation-blocked submit is told apart from one
  // that reached the server.
  const submitRan = useRef(false);

  const form = useForm({
    defaultValues: (initialDefaults.current ?? {}) as T,
    // Validate on CHANGE so errors always reflect current values (blur- or
    // submit-only validators leave stale errors that block submission);
    // DISPLAY waits for blur / a submit attempt — see bind().
    validators: {
      onChange: options.schema as never,
    },
    onSubmit: async ({ value }) => {
      const parsed = options.schema.safeParse(value);
      submitRan.current = true;
      try {
        await options.onSubmit(parsed.success ? parsed.data : (value as T));
      } catch (error) {
        // Rethrow: a throwing onSubmit is the documented way to keep the
        // form open, and swallowing it here would quietly change that.
        notifyError(error);
        throw error;
      }
      if (toastEnabled) addNotification({ message: savedMessage, type: 'success' });
    },
  });

  const values = useStore(form.store, (s) => s.values) as T;
  const fieldMeta = useStore(form.store, (s) => s.fieldMeta) as Record<
    string,
    { errors?: unknown[]; isBlurred?: boolean } | undefined
  >;
  const submitting = useStore(form.store, (s) => s.isSubmitting);
  const isDirty = useStore(form.store, (s) => s.isDirty);
  const attempted = useStore(form.store, (s) => s.submissionAttempts) > 0;

  // A caller using `mutate` (not `mutateAsync`) never throws inside
  // onSubmit — the failure arrives here instead, one render later.
  // notifyError dedupes, so the `mutateAsync` path doesn't double-toast.
  useEffect(() => {
    notifyError(options.serverError);
    // notifyError is stable enough for this: it only reads refs and options
    // that are recomputed each render anyway.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [options.serverError]);

  // Server issues show until the user edits that field again.
  const serverIssues = useMemo(() => fieldErrors(options.serverError), [options.serverError]);
  const [editedSince, setEditedSince] = useState<Set<string>>(new Set());
  // biome-ignore lint/correctness/useExhaustiveDependencies: a NEW server reply resets the per-field dismissals
  useEffect(() => setEditedSince(new Set()), [options.serverError]);

  // Debounced live checks.
  const [checkStates, setCheckStates] = useState<Record<string, SlugCheckState>>({});
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const delay = options.checkDelay ?? 400;
  const runCheck = (name: string, value: unknown) => {
    const checker = options.checks?.[name];
    if (!checker) return;
    if (timers.current[name]) clearTimeout(timers.current[name]);
    setCheckStates((s) => ({ ...s, [name]: { status: 'checking' } }));
    timers.current[name] = setTimeout(() => {
      void checker(value).then(
        (result) =>
          setCheckStates((s) => ({
            ...s,
            [name]: result.ok
              ? { status: 'ok', ...(result.message ? { message: result.message } : {}) }
              : { status: 'taken', ...(result.message ? { message: result.message } : {}) },
          })),
        () => setCheckStates((s) => ({ ...s, [name]: { status: 'idle' } })),
      );
    }, delay);
  };
  useEffect(
    () => () => {
      for (const timer of Object.values(timers.current)) clearTimeout(timer);
    },
    [],
  );

  const bind = <Name extends keyof T & string>(name: Name): FieldBinding<T[Name]> => {
    const meta = fieldMeta[name];
    // Errors are always CURRENT (change-validated); they only SHOW once the
    // user leaves the field or tries to submit — never on first keystroke.
    const visible = attempted || meta?.isBlurred === true;
    return {
      value: values[name],
      error: fieldErrorFor(
        visible ? firstError(meta?.errors) : undefined,
        serverIssues[name],
        editedSince.has(name),
      ),
      onChange: (value) => {
        form.setFieldValue(name, value as never);
        setEditedSince((s) => (s.has(name) ? s : new Set(s).add(name)));
        runCheck(name, value);
      },
      onBlur: () => {
        form.setFieldMeta(name as never, (m) => ({ ...m, isBlurred: true }));
      },
    };
  };

  return {
    /** Bind a kit field: <TextField {...form.bind('title')} />. */
    bind,
    /** Current value of a field (slug suggestFrom etc.). */
    value: <Name extends keyof T & string>(name: Name) => values[name],
    /** Live-check state for a field: <SlugField check={form.check('slug')} />. */
    check: (name: string): SlugCheckState => checkStates[name] ?? { status: 'idle' },
    /** Wire onto the <form> element (HodorForm does this for you). */
    submit: (e?: { preventDefault?: () => void }) => {
      e?.preventDefault?.();
      submitRan.current = false;
      void form.handleSubmit().then(
        () => {
          // Resolved without the handler running = validation blocked it.
          // The fields are already marked; the toast is what stops a submit
          // button that "does nothing" when the offending field is scrolled
          // out of view.
          if (!submitRan.current && toastEnabled) {
            addNotification({ message: VALIDATION_MESSAGE, type: 'error' });
          }
        },
        // onSubmit threw and already toasted; consuming the rejection here
        // keeps it from surfacing as an unhandled promise rejection.
        () => {},
      );
    },
    submitting,
    isDirty,
    serverError: options.serverError,
  };
}

export type HodorFormApi<T extends Record<string, unknown>> = ReturnType<
  typeof useHodorFormBase<T>
>;
