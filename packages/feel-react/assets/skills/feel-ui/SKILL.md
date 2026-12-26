---
name: feel-ui
description: How to build the UI of this project with @feel-system/ui (a daisyUI 5 fork that is not on npm, so you cannot look it up elsewhere), its cva variants and the theme tokens. Use whenever you compose or restyle a view, a layout, a header, footer, menu, filter panel, card or form, edit a *.variants.ts or catalog.json, touch src/app/theme/theme.css, or are about to reach for Tailwind utilities to build a UI structure.
---

# @feel-system/ui in this project

`@feel-system/ui` {{feel:v_feel_system_ui}} is a fork of daisyUI 5 loaded as a Tailwind CSS {{feel:v_tailwindcss}}
plugin from `src/app/theme/theme.css`. Its class names and HTML structure are daisyUI's. It is not published,
so neither your memory nor the web knows this exact version: **the source of truth is
`{{feel:docs}}/ui-classes.md`**, generated from the installed library, with every component class, its parts,
tones, sizes and the common component that wraps it.

## Decide in this order

1. **A common component covers the role** (`src/common/components/catalog.json`, column *Wrapper* of
   `ui-classes.md`) → use it and pick a variant. A new visual case is a **new variant** in its
   `*.variants.ts` (then `npm run feel:catalog`), never a new component and never its raw classes in a view.
2. **feel-ui names the structure but has no wrapper** → write its literal classes in the view:

   | Structure | Classes |
   |---|---|
   | app header, toolbar | `navbar` > `navbar-start` · `navbar-center` · `navbar-end` |
   | footer | `footer` (`md:footer-horizontal`) > `nav` > `footer-title` + links |
   | nav or link list, sidebar | `menu` (`menu-horizontal`, `menu-title`, `menu-active`) |
   | expandable group (filters, FAQ) | `<details className="collapse collapse-arrow">` > `<summary className="collapse-title">` + `collapse-content` |
   | glued controls (search + select + button) | `join` > each control with `join-item` |
   | banner, hero, newsletter block | `hero` > `hero-content` |
   | logo, user picture, initials | `avatar` (`avatar-placeholder`) |
   | path | `breadcrumbs` > `ul` > `li` |
   | separator | `divider` |
   | popover menu | `dropdown` > `dropdown-content` |
   | removable filter chips | `filter` + `filter-reset`, or `badge` |

3. **Nothing names it** → Tailwind utilities for layout only (grid of the page, gaps, widths), with theme
   tokens and the spacing scale.

## Rules

- Classes are literal strings; never build one (`` `menu-${size}` ``): Tailwind ships only what it reads.
- Colors, radii, sizes and depth live only in `theme.css`; in components use semantic tokens (`bg-base-200`,
  `text-base-content/70`, `rounded-box`). No raw colors, arbitrary values or inline styles: `npm run feel:check`
  fails.
- Do not animate anything by hand: motion is declared in the design and drawn by `src/app/theme/motion.gen.css`
  (section *Motion* of `{{feel:docs}}/conventions/styling.md`).
- Check every screen in each theme of `theme.css`: light and, only if the design has one, dark. Never add a dark
  theme the design does not have.

Full rules: `{{feel:docs}}/conventions/components.md` and `{{feel:docs}}/conventions/styling.md`.
