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

## Rules

- Read errors with `useFormState`, not `form.formState` (the React Compiler memoizes it).
- The submit button shows `loading` while the mutation is pending.
- An empty input is `undefined`, never `''` (helpers in `src/common/lib/form-schema.ts`).
- Every field has its label and `aria-invalid="true"` when invalid: the acceptance relies on it.
- Texts come from `messages.gen.ts`; generic messages from `src/common/messages.ts`.

Full rules: `{{feel:docs}}/conventions/forms.md`.
