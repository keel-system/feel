---
name: feel-expo-forms
description: How forms work in this Expo app - React Hook Form with Zod 4 schemas generated from the spec, FormSection, FormField and the native form controls (sheets for choices, steppers, file pickers), the keyboard and validation messages. Use when you render or restyle a form, a field, a filter form or a validation message, or read form-schema.ts or a generated form hook.
---

# Forms

Versions installed: `react-hook-form` {{feel:v_react_hook_form}}, `@hookform/resolvers` {{feel:v_hookform_resolvers}},
`zod` {{feel:v_zod}}. **Zod 4 is not Zod 3**: string formats are top-level (`z.email()`, `z.url()`), custom
messages use the `error` param. For any other API detail read the types under `node_modules/<package>`; never write
Zod 3 from memory.

## Owners

- **The schema and the submit are generated** in the section hook from the spec's `validation`, `required` and
  the contract's request body. A missing rule is a design gap: never validate in the screen.
- Conditions, composite fields (group, repeater, combobox with search), steps, unsaved changes, prefilled values,
  uploads and server checks all come from the hook: the screen renders what it gets and never re-checks a
  condition.
- The screen renders `FormSection` / `FormField` and the controls of `src/common/components/form-controls`, which
  bind each field with `Controller`, name it with its label and set `aria-invalid`.

## On a phone

- `FormSection` has no `<form>`: its `actions` receive `submit`.
- Choices (select, multiselect, combobox) open a sheet of options; a range is a stepper; a file opens the photo
  library or the document picker.
- Give each text box its keyboard (`keyboardType` / `inputMode`), `autoComplete` and, for passwords,
  `secureTextEntry`; keep the keyboard off the field (`keyboardShouldPersistTaps="handled"`,
  `automaticallyAdjustKeyboardInsets`, `KeyboardAvoidingView` for actions pinned to the bottom).

## Rules

- Read errors with `useFormState`, not `form.formState` (the React Compiler memoizes it).
- The submit button shows `loading` while the mutation is pending.
- An empty input is `undefined`, never `''` (helpers in `src/common/lib/form-schema.ts`).
- Texts come from `messages.gen.ts`; generic messages from `src/common/messages.ts`.

Full rules: `{{feel:docs}}/conventions/forms.md`.
