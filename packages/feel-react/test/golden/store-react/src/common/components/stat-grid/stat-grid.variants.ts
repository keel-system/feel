import { cva, type VariantProps } from 'class-variance-authority';

/**
 * Variants of stat-grid: Metrics (section stats).
 * A new case is a new variant (a new key below), never a new component. Classes are literal
 * @feel-system/ui classes: never build them (`btn-${tone}`), Tailwind would not see them.
 */
export const statGridVariants = cva('stats bg-base-100 shadow-sm', {
  variants: {
    direction: {
      horizontal: 'stats-horizontal',
      vertical: 'stats-vertical',
      responsive: 'stats-vertical lg:stats-horizontal',
    },
  },
  defaultVariants: {
    direction: 'responsive',
  },
});

export type StatGridVariants = VariantProps<typeof statGridVariants>;
