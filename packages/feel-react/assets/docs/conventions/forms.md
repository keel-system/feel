# Forms

React Hook Form owns the form state; Zod validates it.

## Generated

For each `form` section the hook `use<Section>Section` in `use-<page>.gen.ts` declares:

- the Zod schema from `fields[].validation`, `required` and the contract's request body (`required`, enums,
  integer types). `match` becomes a `refine`;
- `useForm({ resolver: zodResolver(schema) })` (input and output types are inferred: no generics);
- the submit handler: mutation, outcomes, alert on error;
- the conditions of the design (DSL 0.2): `useWatch` for the values they read; a field hidden by its `visible`
  left out of `fields`; a conditional `required` (or a required field that may be hidden) as a `refine` that
  only fires when the condition holds; `disabled`/`readOnly` on the field config; options that depend on another
  field as a `useQuery` keyed by its value and `enabled` once it has one; `reset` as a `form.watch` subscription.

The helpers in `src/common/lib/form-schema.ts`: `text()`, `number(rules)`, `choice(enum)`, `optional(schema)`. An
empty input is `undefined`, never `''`, so optional fields stay out of the request body.

## In the view

- Render forms with `FormSection` / `FormField` and the form controls of
  `src/common/components/form-controls`; they wire `register`, labels, errors and `aria-*`.
- Read errors through `useFormState` (not `form.formState` directly: the React Compiler memoizes it).
- The submit button shows `loading` while the mutation is pending and is disabled to avoid double submits.
- Never validate in the view (`if (!name) …`): a missing rule belongs in the design (`validation`) so both
  the generated schema and every generator agree.

## Messages

Labels, placeholders, help texts and outcome messages come from `messages.gen.ts`. Generic messages
(`required`, `invalid`, `mismatch`) are in `src/common/messages.ts`; length and range messages are Zod's
(localize them with `z.config` in one place if the app is not in English).

## Files

`widget: file` is `z.any()` with a TODO. Uploads with progress use an isolated XHR helper in
`src/common/lib/upload.ts` (create it only when a design needs it).
