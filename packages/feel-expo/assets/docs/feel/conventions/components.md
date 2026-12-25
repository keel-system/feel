# Components

## Variant before component

Before creating a component, read `src/common/components/catalog.json`: it lists every common component, what it
is for and its variants. A new visual case is a **new variant** of an existing component (a new key in its
`*.variants.ts`), not a new component.

Create a component only when no existing one has the same role (same semantics and structure, not same looks).
Then:

- used by one module → `src/modules/<module>/components/<name>/<name>.tsx`;
- used by two or more modules → `src/common/components/<name>/` with a `<name>.variants.ts`, and run
  `npm run feel:catalog` (fill its `description` and `aliases`).

When a second module needs a module component, **promote it**: move it to `src/common/components/`, never import
it across modules and never copy it. `feel:check` fails if two modules define a component with the same name, or
if a module redefines a common one.

## Anatomy: one cva per part

In React Native a `<Text>` does not inherit the color or the size of its `<View>`, so a component is several parts,
each with its own cva, sharing the same axes:

```
src/common/components/button/
  button.variants.ts   buttonVariants (the box) + buttonTextVariants (its text) (yours)
  button.tsx           the view, typed with ButtonVariants (yours)
```

```ts
export const buttonVariants = cva('flex-row items-center justify-center gap-2 rounded-field border', {
  variants: {
    variant: { default: '', primary: '', ghost: 'border-transparent bg-transparent' },
    appearance: { solid: '', outline: '' },
    size: { sm: 'h-9 px-3', md: 'h-11 px-4' },
  },
  compoundVariants: [
    { variant: 'primary', appearance: 'solid', class: 'bg-primary border-primary' },
    { variant: 'primary', appearance: 'outline', class: 'bg-transparent border-primary' },
  ],
  defaultVariants: { variant: 'default', appearance: 'solid', size: 'md' },
});
```

- **Never two classes for the same property.** NativeWind does not resolve conflicts by order like CSS: what
  combines two axes (tone × appearance, checked × invalid) goes in `compoundVariants`, and the single axes carry no
  color.
- Classes are **literal** strings. Never build a class (`` `bg-${tone}` ``) or pass a template literal as
  `className`: Tailwind only ships the classes it reads. Map each case to a key; join with `cn()`
  (`src/common/lib/cn.ts`) when a caller passes `className` or a class depends on a condition.
- Variant keys are named (`columns: one | two`), not numeric.
- After editing a `*.variants.ts`, run `npm run feel:catalog` so the catalog lists the real variants.
- A link that looks like a button is `<Link href={…} asChild><Button …/></Link>`, never a button with
  `onPress={() => router.push(…)}`.

## Sections

`src/common/sections/<type>-section.tsx` renders one section type of the DSL (form, table, list, cards, detail,
stats, chart, hero, content, tabs) from common components, with the same props as the web app. Screens compose
sections; give a section a different look with props and variants, not by forking the renderer. On a phone a
table is a list of cards (the first column is its title, sortable columns a bar of chips), grids have one or two
columns and selects open a sheet. A `custom` section has no renderer: its stub lives in
`src/modules/<module>/components/<id>/` with the spec's description as a TODO.
When it reads an `operation`, its hook is generated like any other (`use<Section>Section`: `data`, `rows` if the
response is a collection, `text`, `actions`) and the stub already calls it, with its title, actions and empty state:
draw the data, keep those, and never fetch in the component. Remove the TODO when it is drawn:
`npm run feel:check -- --complete` fails while a stub is left.

## Native building blocks

- `ScrollView` for a screen of sections (the seeded screens use it); `FlashList` (`@shopify/flash-list`) only for a
  screen that is one long or endless list.
- `Pressable` for anything that reacts to a tap, `expo-image` (`Image`, it takes `className`) for pictures,
  `SymbolView` (`expo-symbols`) for icons: Material Symbols names on Android and web, SF Symbols on iOS.
- Safe areas: the native header and tab bar already respect them; a view drawn edge to edge uses
  `useSafeAreaInsets()`, the only good reason for an inline `style`.

## Accessibility

Every control has `role` (or `accessibilityRole`) and a name (`aria-label` = the field's label: there is no
`<label for>`); icon-only buttons have an `aria-label` from messages; images have `alt` or are hidden from screen
readers. The accessibility contract of `feel-expo-builder` is what the acceptance relies on.
