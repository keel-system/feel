import { cva, type VariantProps } from 'class-variance-authority';

/**
 * Variants of item-list: Collection in rows (section list): title, subtitle, image, badge and meta of each item.
 * A new case is a new variant (a new key below), never a new component. Classes are literal
 * @feel-system/ui classes: never build them (`btn-${tone}`), Tailwind would not see them.
 */
export const itemListVariants = cva('list rounded-box bg-base-100', {
  variants: {
    appearance: {
      plain: 'shadow-sm',
      border: 'border border-base-300',
    },
  },
  defaultVariants: {
    appearance: 'plain',
  },
});

export type ItemListVariants = VariantProps<typeof itemListVariants>;
