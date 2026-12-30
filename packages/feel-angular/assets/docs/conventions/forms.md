# Forms

Signal Forms (`@angular/forms/signals`) own the state of a form; Zod validates it.

## Generated

For each `form` section, `inject<Section>Section()` in `<page>.logic.gen.ts` declares:

- the Zod schema from `fields[].validation`, `required` and the contract's request body (`required`, enums,
  integer types). `match` becomes a `refine`;
- `form = injectForm({ … })` (`src/common/lib/form.ts`): a model signal, the field tree over it, validated with the schema
  (`validateStandardSchema`), and `values()`, `dirty()`, `submit()`, `reset()`, `clear()`. Errors show after a failed submit;
- the submit: mutation, outcomes, alert on error; it resolves to `true` when it was sent;
- the conditions of the design: a field hidden by its `visible` is absent from `fields`; a conditional `required` is a
  refine that only fires when the condition holds; `disabled`/`readOnly` arrive on the field config and `form.describe`
  applies them to the field tree; options that depend on another field are a query `enabled` once it has a value;
  `form.resetWhen` empties what depends on a field that changes;
- composite fields: a `group` is a nested object (its field configs carry full names); a `repeater`, an array of objects
  with `min`/`max` rows; a `multiselect`, an array; a `daterange`, `dateRange()` (`{ from, to }`, `to` not before `from`); a
  `combobox` with `options.search` keeps what is typed in a signal, debounces it (`src/common/lib/debounced.ts`) and
  queries with it;
- `steps`: the step is a search param (`<section>Step`); `next()` checks the fields of the step before moving on, and
  `fields` only holds those of the current step (the others keep their values);
- `unsaved: confirm`: `guardUnsaved(form.dirty, …)`; the route guard `confirmLeave` asks before leaving to another path, and
  the browser warns on unload. Going back to the initial values, or sending them, leaves nothing pending;
- `defaults`: the read that prefills the form. The form starts with empty values and takes the record when it arrives
  (`ready`); each value is `valueOr(initial, '<path>', <empty value>)`, so a missing one falls back to empty.

The helpers in `src/common/lib/form-schema.ts`: `text()`, `number(rules)`, `choice(enum)`, `optional(schema)` and,
when the app uses one, `dateRange(required)`. An empty input is `undefined` for the schema, never `''`, so optional fields
stay out of the request body.

## In the view

- Render forms with `<app-form-section [form]="logic.form" [fields]="section.fields" [send]="section.submit">`: it draws each
  field with `app-field-control`, which wires the control (`[formField]`), label, errors and `aria-*`.
- On a control with `[formField]`, never bind `value`, `disabled`, `readonly`, `required`, `min`, `max` or `pattern`: the field
  tree owns them, and the compiler rejects it.
- A control of your own implements `FormValueControl` (`readonly value = model(…)`), not `ControlValueAccessor`.
- Never use Reactive Forms (`FormGroup`, `formControlName`) or `ngModel`: one form technology in the app.
- The submit button shows `loading` while the mutation is pending and is disabled. That alone does not stop a double click (the
  second one arrives before it is painted): what is generated sends through `once(name, send)` (`common/lib/once.ts`), and so must
  anything you write that sends something to the server. The acceptance double-clicks it.
- Never validate in the view: a missing rule belongs in the design (`validation`) so every generator agrees.

## Messages

Labels, placeholders, help texts and outcome messages come from `messages.gen.ts`. Generic messages
(`required`, `invalid`, `mismatch`) are in `src/common/messages.ts`.

## Files

`widget: file` is a control of its own (size check, progress, file name). With `upload.operation` the file is uploaded by
`injectUpload()` (`src/common/lib/upload.ts`, with progress) and the form keeps the reference of the response
(`upload.value`); without it the `File` stays in the values and travels in the multipart body of the form.

## Server checks

`validation.remote` is an async refine that calls the operation with the typed client (no cache): a 2xx is valid, a 4xx
shows the message of the design, and a network error or a 5xx lets the value through (the server checks the submit again).
