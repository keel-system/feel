import { cva, type VariantProps } from 'class-variance-authority';

/**
 * Variants of pagination: Previous / next page of a collection (pagination: pages). Its variants style the buttons.
 * A new case is a new variant (a new key below), never a new component. Classes are literal
 * @feel-system/ui classes: never build them (`btn-${tone}`), Tailwind would not see them.
 */
export const paginationVariants = cva('join-item btn', {
  variants: {
    size: {
      xs: 'btn-xs',
      sm: 'btn-sm',
      md: 'btn-md',
    },
  },
  defaultVariants: {
    size: 'sm',
  },
});

export type PaginationVariants = VariantProps<typeof paginationVariants>;
