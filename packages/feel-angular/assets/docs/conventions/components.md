# Components

## Variant before component

Before creating a component, read `src/common/components/catalog.json`: it lists every common component,
what it is for, the `@feel-system/ui` names it covers (`aliases`) and its variants. A new visual case is a
**new variant** of an existing component (a new key in its `*.variants.ts`), not a new component.

Create a component only when no existing one has the same role (same semantics and structure, not same
looks). Then:

- used by one module → `src/modules/<module>/components/<name>/<name>.ts`;
- used by two or more modules → `src/common/components/<name>/` with a `<name>.variants.ts`, and run
  `npm run feel:catalog` (fill its `description` and `aliases`).

When a second module needs a module component, **promote it**: move it to `src/common/components/`, never
import it across modules and never copy it. `feel:check` fails if two modules define a component with the same
name, or if a module redefines a common one.

## A @feel-system/ui class before utilities

Before building a structure with `flex`, `grid`, `border` and `rounded`, look it up in `ui-classes.md` (next to
this folder): every class of `@feel-system/ui` with its parts, tones, sizes and the common component that wraps
it. The library is not on npm, so that file is the only place to look it up.

- It has a wrapper → use the common component (above).
- It has no wrapper (`navbar`, `footer`, `menu`, `collapse`, `join`, `hero`, `avatar`, `breadcrumbs`,
  `dropdown`…) → write its literal classes in the view: no wrapper is needed for a structure without variants
  or state of its own.
- Nothing names it → Tailwind utilities for layout only (page grid, gaps, widths).

```html
<details open class="collapse collapse-arrow border-b border-base-300">
  <summary class="collapse-title">{{ texts.category.label }}</summary>
  <div class="collapse-content">…</div>
</details>
```

## Anatomy

```
src/common/components/button/
  button.variants.ts   cva with literal @feel-system/ui classes (yours)
  button.ts            the component, its inputs typed with VariantProps (yours)
```

```ts
export const buttonVariants = cva('btn', {
  variants: {
    variant: { default: '', primary: 'btn-primary', ghost: 'btn-ghost' },
    size: { sm: 'btn-sm', md: '', lg: 'btn-lg' },
  },
  defaultVariants: { variant: 'default', size: 'md' },
});
```

- Classes are **literal** strings. Never build a class (`` `btn-${tone}` ``): Tailwind only ships the
  classes it reads, so a built class silently disappears in production. Map each case to a key.
- Variant keys are named (`columns: two | three`), not numeric.
- A component applies its variants on its own element (`host: { '[class]': 'classes()' }`, or `class="contents"` and the
  classes inside); the caller chooses variants, it does not pass classes.
- A native element keeps its semantics: `<button appButton>`, `<a appButton [routerLink]="…">`, `<select appSelect>` are
  attribute selectors, so a link that looks like a button is still a link, never a button that navigates.
- Content goes in by projection; what repeats per row or has a place of its own, in a template:
  `<ng-template #actions>`, `<ng-template [appRowActions]="section.rows" let-row>`.
- Behavior of a widget (roles, keyboard, focus) comes from `@angular/aria` or a native element (`<dialog>`), never by hand.
- After editing a `*.variants.ts`, run `npm run feel:catalog` so the catalog lists the real variants.

## Sections

`src/common/sections/<type>-section.ts` renders one section type of the DSL (form, table, list, cards,
detail, stats, chart, hero, content, tabs) from common components. Page views compose sections; give a
section a different look with inputs and variants, not by forking the renderer. A `custom` section has no
renderer: its stub lives in `src/modules/<module>/components/<id>/` with the spec's description as a TODO.
When it reads an `operation`, its logic is generated like any other (`inject<Section>Section()`: `view()` with `data`, `rows` if the
response is a collection, `text`, `actions`) and the stub already calls it, with its title, actions and empty state:
draw the data, keep those, and never fetch in the component. Remove the TODO when it is drawn:
`npm run feel:check -- --complete` fails while a stub is left.

## Accessibility

The accessibility rules of `angular-eslint` are on. Every control has a label (`app-form-field` wires `for`/`aria-describedby`),
icon-only buttons have `aria-label` from messages, dialogs use the common `app-modal`, and focus is never removed
without a visible replacement.
