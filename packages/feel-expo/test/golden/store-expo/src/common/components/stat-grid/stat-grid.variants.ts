import { cva, type VariantProps } from 'class-variance-authority';

/**
 * Variants of stat-grid: Metrics (section stats).
 * A new case is a new variant (a new key below), never a new component. Classes are literal Tailwind classes with
 * the names of the theme (src/theme/tokens.ts): never build them (`bg-${tone}`), Tailwind would not see them.
 * Text is styled on the <Text>, never inherited from a <View>: that is why a component has several parts.
 */
export const statGridVariants = cva('flex-row flex-wrap overflow-hidden rounded-box bg-base-100 shadow-sm', {
  variants: {
    columns: {
      one: '',
      two: '',
    },
  },
  defaultVariants: { columns: 'two' },
});

export const statGridItemVariants = cva('gap-1 border-b border-base-200 p-4', {
  variants: {
    columns: {
      one: 'w-full',
      two: 'w-1/2',
    },
  },
  defaultVariants: { columns: 'two' },
});

export type StatGridVariants = VariantProps<typeof statGridVariants> &
  VariantProps<typeof statGridItemVariants>;
