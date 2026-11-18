# Components

## Variant before component

Before creating a component, read `src/common/components/catalog.json`: it lists every common component,
what it is for, the `@feel-system/ui` names it covers (`aliases`) and its variants. A new visual case is a
**new variant** of an existing component (a new key in its `*.variants.ts`), not a new component.

Create a component only when no existing one has the same role (same semantics and structure, not same
looks). Then:

- used by one module → `src/modules/<module>/components/<name>/<name>.tsx`;
- used by two or more modules → `src/common/components/<name>/` with a `<name>.variants.ts`, and run
  `npm run feel:catalog` (fill its `description` and `aliases`).

When a second module needs a module component, **promote it**: move it to `src/common/components/`, never
import it across modules and never copy it. `feel:check` fails if two modules define a component with the same
name, or if a module redefines a common one.

## Anatomy

```
src/common/components/button/
  button.variants.ts   cva with literal @feel-system/ui classes (yours)
  button.tsx           the view, typed with VariantProps (yours)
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
- Compose classes with `cn()` (`src/common/lib/cn.ts`) when a caller passes `className`.
- A link that looks like a button is a `<Link className={buttonVariants({ variant: 'primary' })}>`, not a
  button with `onClick={navigate}`.
- After editing a `*.variants.ts`, run `npm run feel:catalog` so the catalog lists the real variants.

## Sections

`src/common/sections/<type>-section.tsx` renders one section type of the DSL (form, table, list, cards,
detail, stats, chart, hero, content, tabs) from common components. Page views compose sections; give a
section a different look with props and variants, not by forking the renderer. A `custom` section has no
renderer: its stub lives in `src/modules/<module>/components/<id>/` with the spec's description as a TODO.

## Accessibility

`eslint-plugin-jsx-a11y` is on. Every control has a label (`FormField` wires `htmlFor`/`aria-describedby`),
icon-only buttons have `aria-label` from messages, dialogs use the common `Modal`, and focus is never removed
without a visible replacement.
