---
name: hodor-build-form
description: Build or change any create/edit form. Use whenever a screen needs user input — every form is a HodorForm; never hand-roll <form> or bind raw <input>s.
---

# Build a form

**The model: every form is a `HodorForm` (or `SchemaForm`); every input is
a hodor Field; anything a field needs from the server is a form recipe.**
The engine owns validation timing (validate on change, display after
blur/submit), per-field server-error mapping, dirty state, and debounced
live checks — a hand-rolled form silently loses all of that.

## Steps

1. **Prefer the generated `SchemaForm`.** Model screens already render one
   from the create schema; name smarts pick the right field (`slug` →
   SlugField following title, `password` → PasswordField, long-text names →
   textarea, enums → select, dates → DateField). Stay on it as long as you
   can — `omit` hides fields, `overrides` swaps a single field without
   leaving schema derivation:

   ```tsx
   overrides={{ category_id: (bind) => <ComboboxField label="Category" … /> }}
   ```

2. **Graduate to `useHodorForm` + `HodorForm`** only when composition
   outgrows the schema (sections, media pickers, cross-field UI). Complete
   defaults are REQUIRED (empty strings, not undefined — an undefined field
   can never validate clean). `form.bind(name)` returns
   `{ value, onChange, onBlur, error }`; every kit field takes that spread.
   Pass `serverError: mutation.error ?? undefined` (react-query idle error
   is `null`).

3. **Pick fields from the kit** (`packages/client/src/form/`): Text,
   Textarea (`mono` for markdown), Number, Checkbox, Switch, Select, Date,
   Password, Slug (`suggestFrom` + `check`), Ref, **Combobox** (typeahead
   single-select — same props as Ref, use it when the list is long),
   **Tags** (multi-select chips, `number[]`), Attachments (media block).
   One-off controls compose the `Field` chrome directly. Group with
   `FormSection`. Never restyle inline — fields consume the L2 `--field-*`
   tokens; theme changes go to `index.css` (and `theme.test.ts`).

4. **Server halves are generated, never improvised:**
   - live uniqueness → `hodor add form-recipe checks --model X` (auto-run
     by `add model` for slug fields); client side is
     `checks={{ slug: makeCheck('/xs/checks/slug', () => editId) }}`.
   - titled multi-file uploads → `hodor add form-recipe attachments
     --model X --role gallery`, render `<XAttachments xId={id} />`.

5. **Wire mutations** with the typed client; on failure the engine maps zod
   issues under their fields and banners the rest — do not add manual error
   plumbing.

## Verification (all must pass)

- [ ] No raw `<form>`/`<input>` outside the kit (`grep -rn '<form' packages/client/src/modules` finds only HodorForm output)
- [ ] Submit with empty required fields: inline errors appear, no banner-only failure
- [ ] Slug/checks fields show "Available"/"Already taken" while typing (if present)
- [ ] A failed server mutation lands its message under the right field
- [ ] `pnpm typecheck && pnpm lint` green
