import { cva, type VariantProps } from 'class-variance-authority';

/**
 * Variants of empty-state: Empty collection (empty: of table, list and cards).
 * A new case is a new variant (a new key below), never a new component. Classes are literal
 * @feel-system/ui classes: never build them (`btn-${tone}`), Tailwind would not see them.
 */
export const emptyStateVariants = cva('flex flex-col items-center gap-3 rounded-box border border-dashed border-base-300 p-8 text-center', {
  variants: {
    size: {
      sm: 'p-4 text-sm',
      md: '',
    },
  },
  defaultVariants: {
    size: 'md',
  },
});

export type EmptyStateVariants = VariantProps<typeof emptyStateVariants>;
