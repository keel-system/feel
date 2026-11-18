import { cva, type VariantProps } from 'class-variance-authority';

/**
 * Variants of card-grid: Collection in cards (section cards).
 * A new case is a new variant (a new key below), never a new component. Classes are literal
 * @feel-system/ui classes: never build them (`btn-${tone}`), Tailwind would not see them.
 */
export const cardGridVariants = cva('grid gap-4', {
  variants: {
    columns: {
      two: 'sm:grid-cols-2',
      three: 'sm:grid-cols-2 lg:grid-cols-3',
      four: 'sm:grid-cols-2 lg:grid-cols-4',
    },
  },
  defaultVariants: {
    columns: 'three',
  },
});

export type CardGridVariants = VariantProps<typeof cardGridVariants>;
