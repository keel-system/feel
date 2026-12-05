# Forms

React Hook Form owns the form state; Zod validates it. The hooks are the web app's: what changes on a phone is
the controls.

## Generated

For each `form` section the hook `use<Section>Section` in `use-<page>.gen.ts` declares:

- the Zod schema from `fields[].validation`, `required` and the contract's request body; `match` becomes a
  `refine`;
- `useForm({ resolver: zodResolver(schema) })` and the submit handler: mutation, outcomes, alert on error;
- the conditions of the design: a hidden field is left out of `fields`, a conditional `required` is a `refine`,
  `disabled`/`readOnly` arrive on the field config, options that depend on another field wait for it;
- composite fields: a `group` (full names), a `repeater` (`useFieldArray`, `min`/`max`), a `multiselect`, a
  `daterange`, a `combobox` with a server search (debounced in the hook);
- `steps` (the step is a search param; `wizard.next()` validates the step), `unsaved: confirm` (asks before
  leaving with changes: `usePreventRemove` and the router's blockers) and `defaults` (the read that prefills it).

The helpers are in `src/common/lib/form-schema.ts`: an empty input is `undefined`, never `''`.

## In the view

- Render forms with `FormSection` / `FormField` and the controls of `src/common/components/form-controls`: they
  bind each field with `Controller`, name it with its label (`aria-label`) and mark it `aria-invalid` when invalid.
  `FormSection` has no `<form>`: its `actions` receive `submit`.
- Native controls: a select, a multiselect and a combobox open a sheet of options; a range is a stepper (−/+,
  `adjustable`). Give each text box the keyboard of its field (`keyboardType` / `inputMode`: email, number, phone),
  `autoComplete` for the OS autofill and `secureTextEntry` for a password: the input takes them as props.
- Keep the keyboard from covering the field: give the form screen's `ScrollView`
  `keyboardShouldPersistTaps="handled"` and `automaticallyAdjustKeyboardInsets` (iOS), and wrap it in a
  `KeyboardAvoidingView` when Figma pins the actions to the bottom.
- Read errors through `useFormState` (not `form.formState`: the React Compiler memoizes it).
- The submit button shows `loading` while the mutation is pending and is disabled to avoid double submits.
- Never validate in the view (`if (!name) …`): a missing rule belongs in the design (`validation`).

## Messages

Labels, placeholders, help texts and outcome messages come from `messages.gen.ts`. Generic messages (`required`,
`invalid`, `mismatch`) are in `src/common/messages.ts`.

## Files

`widget: file` is `FileUpload`: it opens the photo library or the document picker, checks the size and shows the
progress and the file name. With `upload.operation` the file is uploaded on its own (`uploadFile`) and the form
keeps the reference of the response; without it the picked file (`{ uri, name, type }`) travels in the multipart
body of the form.
