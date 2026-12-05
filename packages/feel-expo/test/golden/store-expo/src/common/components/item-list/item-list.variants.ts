import { cva, type VariantProps } from 'class-variance-authority';

/**
 * Variants of item-list: Collection in rows (section list): title, subtitle, image, badge and meta of each item.
 * A new case is a new variant (a new key below), never a new component. Classes are literal Tailwind classes with
 * the names of the theme (src/theme/tokens.ts): never build them (`bg-${tone}`), Tailwind would not see them.
 * Text is styled on the <Text>, never inherited from a <View>: that is why a component has several parts.
 */
export const itemListVariants = cva('overflow-hidden rounded-box bg-base-100', {
  variants: {
    appearance: {
      plain: 'shadow-sm',
      border: 'border border-base-300',
    },
  },
  defaultVariants: { appearance: 'plain' },
});

export const itemListRowVariants = cva('flex-row items-center gap-3 border-b border-base-200 p-3', {
  variants: {
    appearance: {
      plain: '',
      border: '',
    },
  },
  defaultVariants: { appearance: 'plain' },
});

export type ItemListVariants = VariantProps<typeof itemListVariants> &
  VariantProps<typeof itemListRowVariants>;
