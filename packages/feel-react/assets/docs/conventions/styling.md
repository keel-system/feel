# Styling

## One design system: `src/app/theme/theme.css`

It disables the built-in themes of `@feel-system/ui` and declares the two brand themes of the app (light and
dark), seeded from the base themes of `app.feel.yaml`. **Colors, radii, border widths, sizes and depth are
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

Write values in `oklch()` when converting; keep both themes coherent (the dark theme is not an inversion:
check contrast of every `-content` pair). Fonts go in `theme.css` too (`@theme { --font-sans: … }`).

## In components

- Only semantic tokens: `bg-primary`, `text-primary-content`, `bg-base-200`, `text-base-content/70`,
  `border-base-300`, `rounded-box`, `rounded-field`.
- Spacing and sizes from the Tailwind scale (`p-4`, `gap-6`, `max-w-5xl`), never arbitrary values
  (`w-[13px]`, `bg-[#0f0]`).
- No inline `style`, no hex/rgb/hsl/oklch in `src/` (outside `theme.css`). `feel:check` enforces all of it.
- If Figma uses a value the scale lacks, either round to the nearest step or add a token in `theme.css`
  (`@theme { --spacing-sidebar: 17rem }` → `w-sidebar`). Never hard-code it in the component.

## Light and dark

The theme switches with `data-theme` (see `src/common/stores/ui.store.ts` and `use-theme-sync.ts`). Check
every composed screen in both themes: a color that only works in one means a raw value slipped in.
