# Styling

## One design system: `src/theme/tokens.ts`

It holds the two themes of the app (light and dark), seeded from the base themes of `app.feel.yaml` in
`@feel-system/ui` and converted to what React Native understands. **Colors and radii are defined only there.**
`tailwind.config.js` (generated) exposes each token as a semantic class, and `ThemeProvider` applies the light or
dark values with the mode of the phone.

- Colors are **RGB channels** (`'45 105 222'`), so the opacity modifiers work (`bg-primary/50`). Convert Figma's
  hex or oklch values to channels.
- Radii are **numbers in px** (`'--radius-box': 12`): a string such as `'0.5rem'` crashes a `TextInput` on Android.
- Keep the same keys in both modes. A new token (a new key) needs `feel-expo build --refresh` to become a class.

When composing from Figma, read its variables (the Figma MCP server's `get_variable_defs`) and map them:

| Figma variable | Token |
|---|---|
| brand / primary color and its text color | `--color-primary`, `--color-primary-content` |
| secondary, accent, neutral | `--color-secondary`, `--color-accent`, `--color-neutral` (+ `-content`) |
| screen / surface backgrounds | `--color-base-100`, `--color-base-200`, `--color-base-300` |
| body text | `--color-base-content` |
| info, success, warning, error | `--color-info`, `--color-success`, `--color-warning`, `--color-error` (+ `-content`) |
| card / modal radius | `--radius-box` |
| button / input radius | `--radius-field`, `--radius-selector` |

Keep both themes coherent (the dark theme is not an inversion: check the contrast of every `-content` pair).

## In components

- Only semantic classes: `bg-primary`, `text-primary-content`, `bg-base-200`, `text-base-content/70`,
  `border-base-300`, `rounded-box`, `rounded-field`.
- Spacing and sizes from the Tailwind scale (`p-4`, `gap-6`, `h-11`). Arbitrary values only for fractions the scale
  lacks (`w-[48%]`); never `w-[13px]` or `bg-[#0f0]`.
- No hex/rgb/hsl/oklch in `src/` outside `src/theme/`, and no color names (`'white'`) either. A prop that takes a
  color and not a class (`ActivityIndicator`, `placeholderTextColor`, `tintColor`, react-native-svg) gets it from
  `useThemeColor('primary')` (`src/theme/use-theme-color.ts`).
- Inline `style` only for values computed at runtime (safe-area insets, a progress width). `feel:check` enforces
  all of it.
- If Figma uses a value the scale lacks, round to the nearest step; never hard-code it in a component.

## Light and dark

The mode is the phone's (`useColorScheme`). Check every composed screen in both: a color that only works in one
means a raw value slipped in. In the browser, switch the system or the DevTools color scheme.
