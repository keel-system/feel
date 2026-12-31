# Forms

React Hook Form owns the form state; Zod validates it.

## Generated

For each `form` section the hook `use<Section>Section` in `use-<page>.gen.ts` declares:

- the Zod schema from `fields[].validation`, `required` and the contract's request body (`required`, enums,
  integer types). `match` becomes a `refine`;
- `useForm({ resolver: zodResolver(schema) })` (input and output types are inferred: no generics);
- the submit handler: mutation, outcomes, alert on error; it resolves to `true` when it was sent;
- the conditions of the design (DSL 0.2): `useWatch` for the values they read; a field hidden by its `visible`
  left out of `fields`; a conditional `required` (or a required field that may be hidden) as a `refine` that
  only fires when the condition holds; `disabled`/`readOnly` on the field config; options that depend on another
  field as a `useQuery` keyed by its value and `enabled` once it has one; `reset` as a `form.subscribe` subscription.
- composite fields (DSL 0.2): a `group` is a nested `z.object` (its field configs carry full names); a
  `repeater` is `z.array(z.object(…))` with `min`/`max` rows, rendered with `useFieldArray`; a `multiselect` is
  `z.array(…)` (the contract's enum, if any); a `daterange` is `dateRange()` (`{ from, to }`, `to` not before
  `from`); a `combobox` with `options.search` keeps what is typed in state, debounces it
  (`src/common/hooks/use-debounced-value.ts`) and queries with it as `q`.
- `steps`: the step is a search param (`<section>Step`); `wizard.next()` runs `form.trigger` on the fields of the
  step before moving on, and `fields` only holds those of the current step (the others keep their values). The
  whole schema is checked on the last step's submit.
- `unsaved: confirm`: `useBlocker` asks (the common `confirm` dialog, `messages.unsaved`) before leaving to
  another path while the form is dirty, and the browser warns on unload; a successful submit is not blocked.
- `defaults`: the read that prefills the form, with `useSuspenseQuery` before `useForm`; each default value is
  `valueOr(initial, '<path>', <empty value>)` (`src/common/lib/record.ts`), so a missing or mistyped value falls
  back to empty. The route loader prefetches it.

The helpers in `src/common/lib/form-schema.ts`: `text()`, `number(rules)`, `choice(enum)`, `optional(schema)` and,
when the app uses one, `dateRange(required)`. An empty input is `undefined`, never `''`, so optional fields stay
out of the request body.

## In the view

- Render forms with `FormSection` / `FormField` and the form controls of
  `src/common/components/form-controls`; they wire `register`, labels, errors and `aria-*`.
- Read errors through `useFormState` (not `form.formState` directly: the React Compiler memoizes it).
- The submit button shows `loading` while the mutation is pending and is disabled. That alone does not stop a double click (the
  second one arrives before it is painted): what is generated sends through `once(name, send)` (`common/lib/once.ts`), and so must
  anything you write that sends something to the server. The acceptance double-clicks it.
- Never validate in the view (`if (!name) …`): a missing rule belongs in the design (`validation`) so both
  the generated schema and every generator agree.

## Messages

Labels, placeholders, help texts and outcome messages come from `messages.gen.ts`. Generic messages
(`required`, `invalid`, `mismatch`) are in `src/common/messages.ts`; length and range messages are Zod's
(localize them with `z.config` in one place if the app is not in English).

## Files

`widget: file` is a controlled field rendered by `FileUpload` (size check, progress, file name). With
`upload.operation` the file is uploaded on its own by `uploadFile` (`src/common/lib/upload.ts`, XHR because fetch
reports no upload progress) and the form keeps the reference of the response (`upload.value`); without it the
`File` stays in the values and travels in the multipart body of the form (`format: binary` is typed as `Blob`).

## Server checks

`validation.remote` is a `refine` that calls the operation with the typed client (no cache) through
`remoteValid`: a 2xx is valid, a 4xx shows the message of the design, and a network error or a 5xx lets the value
through (the server checks the submit again).
