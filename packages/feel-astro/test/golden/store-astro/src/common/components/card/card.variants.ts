import { cva, type VariantProps } from 'class-variance-authority';

/**
 * Variants of card: Surface that groups content: a card of a collection, a panel of a page.
 * A new case is a new variant (a new key below), never a new component. Classes are literal
 * @feel-system/ui classes: never build them (`btn-${tone}`), Tailwind would not see them.
 */
export const cardVariants = cva('card bg-base-100', {
  variants: {
    appearance: {
      plain: 'shadow-sm',
      border: 'card-border',
      dash: 'card-dash',
    },
    size: {
      xs: 'card-xs',
      sm: 'card-sm',
      md: 'card-md',
      lg: 'card-lg',
      xl: 'card-xl',
    },
    layout: {
      stacked: '',
      side: 'card-side',
    },
  },
  defaultVariants: {
    appearance: 'plain',
    size: 'md',
    layout: 'stacked',
  },
});

export type CardVariants = VariantProps<typeof cardVariants>;
