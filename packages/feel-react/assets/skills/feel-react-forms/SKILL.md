---
name: feel-react-forms
description: How forms work in this project - React Hook Form with Zod 4 schemas generated from the spec, FormSection, FormField and the common form controls. Use when you render or restyle a form, a field, a filter form or a validation message, or read form-schema.ts or a generated form hook.
---

# Forms

Versions installed: `react-hook-form` {{feel:v_react_hook_form}}, `@hookform/resolvers` {{feel:v_hookform_resolvers}},
`zod` {{feel:v_zod}}. **Zod 4 is not Zod 3**: string formats are top-level (`z.email()`, `z.url()`, `z.uuid()`),
custom messages use the `error` param, and locales are set once with `z.config`. For any other API detail read
the types under `node_modules/<package>` or the docs of exactly that version; never write Zod 3 from memory.

## Owners

- **The schema and the submit are generated** in the section hook (`use-<page>.gen.ts`) from the spec's
  `fields[].validation`, `required` and the contract's request body. A missing rule is a design gap: never
  validate in the view (`if (!name) …`).
- The view renders `FormSection` / `FormField` and the controls of `src/common/components/form-controls`,
  which wire `register`, labels, errors and `aria-*`.
- **Conditions come from the hook.** A field that shows only for some values is simply absent from `fields`; a
  conditional `required` is a refine of the schema; `disabled` and `readOnly` arrive on each field config (a
  select whose options depend on another field is disabled until that one has a value, and `reset` empties it
  when it changes); actions carry `visible`/`disabled` (functions of the row in row actions). The view renders
  what it gets and never re-checks a condition (`values.type === 'business' && …`). The operators live in
  `src/common/lib/conditions.ts` (generated).
- **Composite fields come from the hook too.** A `group` config carries its `fields` (full names,
  `dimensions.width`); a `repeater` carries the fields of one row, the values of a new row (`row`) and `min`/`max`;
  a `combobox` with a server search carries `onSearch` (the hook debounces it and runs the query); a prefilled
  form (`defaults`) has its initial values in `useForm` already. `FormSection` renders all of them: restyle its
  pieces, but keep a group and each repeater row as a `fieldset` named by its label («Variants 2»), the add /
  remove buttons with the common `add` / `remove` texts and the combobox as `role="combobox"` with `role="option"`
  items — the acceptance finds them by those roles.
- **Steps and unsaved changes too.** A multi-step form (`wizard` in the hook) already filters `fields` to the
  current step (kept in the URL), validates the step on `next()` and exposes `first`/`last`/`back()`; the view only
  shows `Steps`, Previous / Next (the common `previous` / `next` texts) and the submit on the last step. A form with
  `unsaved` blocks leaving the page with `useBlocker` in the hook: never add a second guard in the view.
- **Files and server checks too.** A `file` config carries `accept`, `maxSize` and, when it uploads on its own,
  `upload` (it posts with `src/common/lib/upload.ts`, with progress, and resolves the reference the form keeps);
  `FileUpload` checks the size and shows the progress and the file name. A `validation.remote` is a `refine` of the
  schema (`remoteValid` in `form-schema.ts`): never call the check from the view.

## Rules

- Read errors with `useFormState`, not `form.formState` (the React Compiler memoizes it).
- `on.success.reset` is generated: `submit` empties the form, so the view does nothing. When only the `notes` ask for it, the view
  does it with what `submit` resolves to (whether it was sent): `onSubmit={async (values) => { if (await section.submit(values)) section.form.reset(); }}`.
- The submit button shows `loading` while the mutation is pending; what you send yourself goes through `once()` (`common/lib/once.ts`).
- An empty input is `undefined`, never `''` (helpers in `src/common/lib/form-schema.ts`).
- Every field has its label and `aria-invalid="true"` when invalid: the acceptance relies on it.
- Texts come from `messages.gen.ts`; generic messages from `src/common/messages.ts`.

Full rules: `{{feel:docs}}/conventions/forms.md`.
