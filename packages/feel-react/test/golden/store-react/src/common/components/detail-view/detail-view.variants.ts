import { cva, type VariantProps } from 'class-variance-authority';

/**
 * Variants of detail-view: One record as label / value pairs (section detail).
 * A new case is a new variant (a new key below), never a new component. Classes are literal
 * @feel-system/ui classes: never build them (`btn-${tone}`), Tailwind would not see them.
 */
export const detailViewVariants = cva('grid gap-x-6 gap-y-4', {
  variants: {
    columns: {
      one: '',
      two: 'sm:grid-cols-2',
      three: 'sm:grid-cols-2 lg:grid-cols-3',
    },
  },
  defaultVariants: {
    columns: 'two',
  },
});

export type DetailViewVariants = VariantProps<typeof detailViewVariants>;
