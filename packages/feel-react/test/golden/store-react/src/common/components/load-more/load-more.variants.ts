import { cva, type VariantProps } from 'class-variance-authority';

/**
 * Variants of load-more: End of an endless collection (pagination: infinite): loads the next page when it scrolls into view, or on click.
 * A new case is a new variant (a new key below), never a new component. Classes are literal
 * @feel-system/ui classes: never build them (`btn-${tone}`), Tailwind would not see them.
 */
export const loadMoreVariants = cva('btn', {
  variants: {
    appearance: {
      outline: 'btn-outline',
      ghost: 'btn-ghost',
      soft: 'btn-soft',
    },
    size: {
      sm: 'btn-sm',
      md: 'btn-md',
    },
  },
  defaultVariants: {
    appearance: 'outline',
    size: 'sm',
  },
});

export type LoadMoreVariants = VariantProps<typeof loadMoreVariants>;
