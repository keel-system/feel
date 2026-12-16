---
name: feel-expo-ui
description: How to build the UI of this Expo app - NativeWind classes from the theme tokens of src/theme/tokens.ts, the common components and their cva variants (one per part), the section renderers and the accessibility contract, on a phone and in the web export. Use whenever you compose or restyle a screen, a section, a card, a form, the navigation menu or a modal, edit a *.variants.ts or catalog.json, touch src/theme/tokens.ts, or are about to style with style={} or a raw color.
---

# UI in this project

`nativewind` {{feel:v_nativewind}} with `tailwindcss` {{feel:v_tailwindcss}} (NativeWind 4: Tailwind 3 syntax, not
Tailwind 4), `class-variance-authority` {{feel:v_class_variance_authority}}, React Native {{feel:v_react_native}}
on Expo {{feel:v_expo}}. Newer than most of what you remember: for API detail read the types under
`node_modules/<package>` or the docs of exactly that version, and take the seeded components as the reference
shape.

## Decide in this order

1. **A common component covers the role** (`src/common/components/catalog.json`) → use it and pick a variant. A
   new visual case is a **new variant** in its `*.variants.ts` (then `npm run feel:catalog`), never a new
   component and never its raw classes in a screen.
2. **A section renderer covers it** (`src/common/sections/`) → pass props; do not fork it.
3. **Nothing covers it** → `View`, `Text`, `Pressable` and NativeWind utilities for layout (flex, gaps, padding),
   with the semantic classes of the theme.

## Rules that differ from the web

- A `<Text>` does not inherit color or size from its `<View>`: style the text itself. That is why a component has
  one cva per part (`buttonVariants` for the box, `buttonTextVariants` for its label).
- **Never two classes for the same property**: NativeWind does not resolve conflicts by order. Two axes that
  combine (tone × appearance) go in `compoundVariants`.
- Every string inside a `<Text>`; no `div`/`span`; no `hover:`, `grid` or `fixed` (flexbox only, column by default).
- Colors only from the theme: classes (`bg-primary`, `text-base-content/70`, `border-base-300`) and, for a prop
  that takes a color, `useThemeColor('primary')`. No hex, rgb or color names; no arbitrary values but fractions
  (`w-[48%]`); `style` only for runtime values (safe-area insets).
- Classes are literal; join conditional ones with `cn()` (`src/common/lib/cn.ts`), never a template literal.
- Icons: `SymbolView` from `expo-symbols` with `{ ios, android, web }` names. Pictures: `Image` from `expo-image`.
- Check every screen in each mode of `tokens.ts`: light and, only if the design has one, dark (the phone's mode).
  Never add a dark mode the design does not have.

## Accessibility contract

The acceptance (web) and Maestro (phone) find everything by role, name and the spec's texts: title as the only
`role="heading"` `aria-level={1}`; modals are `dialog`s named by their title; toasts `status`/`alert`; table cards
are `listitem`s; tabs `role="tab"` + `aria-selected`; fields named by their label (`aria-label`) with
`aria-invalid`; actions are `button`/`link` with the spec's text.

Full rules: `{{feel:docs}}/conventions/components.md` and `{{feel:docs}}/conventions/styling.md`.
