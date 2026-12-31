---
name: feel-angular-forms
description: How forms work in this project - Signal Forms with Zod 4 schemas generated from the spec, app-form-section, app-form-field and the common form controls. Use when you render or restyle a form, a field, a filter form or a validation message, write a custom control, or read form.ts, form-schema.ts or the logic of a form.
---

# Forms

Versions installed: `@angular/forms` {{feel:v_angular_forms}} (the `@angular/forms/signals` entry), `zod` {{feel:v_zod}}.
**Signal Forms are not Reactive Forms**: a model `signal`, `form(model, schema)` and `[formField]` on the control; no
`FormGroup`, `formControlName` or `ngModel`. **Zod 4 is not Zod 3**: string formats are top-level (`z.email()`,
`z.url()`), custom messages use the `error` param. For any other detail read the types under `node_modules/@angular/forms`.

## Owners

- **The schema and the submit are generated** in the logic of the section from the spec's `fields[].validation`, `required`
  and the contract's request body. A missing rule is a design gap: never validate in the view.
- The view renders `<app-form-section>`, which draws every field config with `app-field-control` and the controls of
  `src/common/components/form-controls`: `[formField]`, labels, errors and `aria-*` are wired there.
- **Conditions come from the logic.** A field that shows only for some values is absent from `fields`; a conditional
  `required` is a refine; `disabled` and `readOnly` reach the field tree through `form.describe`. The view renders what it
  gets and never re-checks a condition.
- **Composite fields too.** Restyle the pieces of a group, a repeater or a combobox, but keep a group and each repeater row
  as a `fieldset` named by its label («Variants 2»), the add / remove buttons with the common `add` / `remove` texts and the
  combobox as `role="combobox"` with `role="option"` items: the acceptance finds them by those roles.
- **Steps, unsaved changes, files and server checks too**: the step lives in the URL, `confirmLeave` guards the route, the
  upload reports its progress and a remote check is part of the schema. Never add a second one in the view.

## Rules

- On an element with `[formField]`, binding `value`, `disabled`, `readonly`, `required`, `min`, `max` or `pattern` does not
  compile: the field tree owns them.
- A control of your own implements `FormValueControl<T>` (`readonly value = model.required<T>()`), and gets the errors as
  `hasError` / `describedBy`, like the ones in `form-controls.ts`.
- `on.success.reset` is generated: `submit` empties the form, so the view does nothing. When only the `notes` ask for it, the view
  does it with what `submit` resolves to (whether it was sent): `[send]="send"`, with `send = async (values:
  Parameters<ReturnType<typeof this.logic.view>['submit']>[0]) => { if (await this.logic.view().submit(values)) this.logic.form.clear(); }`.
- The submit button shows `loading` while the mutation is pending; what you send yourself goes through `once()` (`common/lib/once.ts`).
- Every field has its label and `aria-invalid="true"` when invalid: the acceptance relies on it.
- Texts come from `messages.gen.ts`; generic messages from `src/common/messages.ts`.

Full rules: `{{feel:docs}}/conventions/forms.md`.
