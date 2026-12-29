# Styling

## One design system: `src/app/theme/theme.css`

It disables the built-in themes of `@feel-system/ui` and declares the brand themes of the app, seeded from the
base themes of `app.feel.yaml`: a light one and, **only if the design has a dark mode** (`theme.dark`), a dark one. **Colors, radii, border widths, sizes and depth are
defined only there.**

When composing from Figma, read its variables (the Figma MCP server's `get_variable_defs`) and map them to
the theme tokens:

| Figma variable | Token |
|---|---|
| brand / primary color and its text color | `--color-primary`, `--color-primary-content` |
| secondary, accent, neutral | `--color-secondary`, `--color-accent`, `--color-neutral` (+ `-content`) |
| page / surface backgrounds | `--color-base-100`, `--color-base-200`, `--color-base-300` |
| body text | `--color-base-content` |
| info, success, warning, error | `--color-info`, `--color-success`, `--color-warning`, `--color-error` (+ `-content`) |
| card / modal radius | `--radius-box` |
| button / badge radius | `--radius-field`, `--radius-selector` |
| control size, border width | `--size-field`, `--size-selector`, `--border` |
| depth, noise | `--depth`, `--noise` |

Write values in `oklch()` when converting; with a dark theme, keep both coherent (the dark theme is not an
inversion: check contrast of every `-content` pair). Fonts go in `theme.css` too (`@theme { --font-sans: … }`).

**Loading a font** (the design uses one the browser does not have) happens in `theme.css` too, never through npm:
`package.json` belongs to the generator, so a package added there turns every `feel-angular build --refresh` into a
conflict. Put its files in `public/fonts/` and declare them with `@font-face` in `theme.css`, with the family name the frame uses. **Get
the files**: for a family of Google Fonts, `curl` its CSS (`https://fonts.googleapis.com/css2?family=<Family>:wght@400;700`, with a
browser user agent) and download the `woff2` it names; for another open one, from its own site. Only when it is not free, or the
download fails, use the nearest free family
**under its own name** (its `@font-face` and the token that uses it; never the frame's name on another family's file) and declare a
`font` exception for the page the gate names, whose reason names the frame's family and what you
really tried: the addresses you requested and what they answered, never a search you did not make. With that exception the gate compares the **width** of
each text instead of its size and weight: give the substitute the size at which its texts are as wide as the frame's. Do not import it
from a CDN (`@import url("https://fonts.googleapis.com/…")`): the Angular build fetches and inlines external
fonts, so a build without network fails, and with it the acceptance and the fidelity gate. Load only the
weights the design uses, and every weight the shared components use (`font-semibold` is 600).

## In components

- Only semantic tokens: `bg-primary`, `text-primary-content`, `bg-base-200`, `text-base-content/70`,
  `border-base-300`, `rounded-box`, `rounded-field`.
- Spacing and sizes from the Tailwind scale (`p-4`, `gap-6`, `max-w-5xl`), never arbitrary values
  (`w-[13px]`, `bg-[#0f0]`).
- No inline `style` (`[style.width.%]="value"` passes when it draws data), no hex/rgb/hsl/oklch in `src/` (outside `theme.css`). `feel:check` enforces all of it.
- If Figma uses a value the scale lacks, either round to the nearest step or add a token in `theme.css`
  (`@theme { --spacing-sidebar: 17rem }` → `w-sidebar`). Never hard-code it in the component.

## Motion

What the app animates is a decision of the design, not of a view: `motion` in `app.feel.yaml`, in a page or in a
section. The generator draws it in `src/app/theme/motion.gen.css` (without it, the design adds none), so **a view never
needs to do anything for it**, beyond keeping its `data-feel-*` anchors on an element that wraps the whole section.

- The components of `@feel-system/ui` bring their own transitions (modals, menus, toasts, buttons). Do not add to them.
- No animation library, no `@keyframes`, no `animate-*`, no `transition-all`. A hover or a pressed state you compose may
  use `transition-colors`, `transition-opacity` or `transition-transform`, up to `duration-200`.
- Never animate what the user waits for or repeats: typing, filtering, sorting, paging, an error.
- Motion is never the only signal: a text, an icon or a color says it too, for who asked their system for less motion.
- If Figma shows a motion the design does not declare, report it as a design gap (`/feel-motion` in the design
  workspace); do not write it by hand.

`npm run feel:check` (rule `motion`) enforces it.

## Light and dark

Only when `theme.css` declares a dark theme (the design has one and `app.feel.yaml` declares `theme.dark`). The
theme switches with `data-theme` (see `src/common/stores/ui.store.ts` and `src/common/lib/theme-sync.ts`). Check every
composed screen in both themes: a color that only works in one means a raw value slipped in.

Without a dark theme the app has one theme, also when the system prefers dark. **Do not invent a dark mode the
design does not have** (dark tokens, plates behind logos, `dark:` variants): if it is needed, it is a design
decision that comes back through `app.feel.yaml`.
